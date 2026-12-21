import { Request, Response } from "express";
import { Op } from "sequelize";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { modalitesDisponibles, serviceDessertZone, tarifsEmballage } from "../__helpers/helper.transport";
import { Emballages } from "../__models/model.emballages";
import { Produits } from "../__models/model.produits";
import { lieuxLivraison } from "../__helpers/helper.checkout";
import { ZonesLivraison, IZoneLivraison } from "../__models/model.zoneslivraison";
import { Typelivraisons } from "../__models/model.typelivraison";
import { Services } from "../__services/serives.all";
import { log } from "console";
import { Cooperatives } from "../__models/model.cooperatives";
import { Transporteurs } from "../__models/model.transporteurs";
import { lieuxDistincts } from "../__helpers/helper.trajets";

const CHAMPS_MONTANT = ['prix_kg', 'forfait_entrepot', 'forfait_proximite', 'forfait_domicile'] as const

/**
 * Valide et normalise une zone saisie dans l'admin. Un forfait vide = la
 * modalité n'est pas proposée dans la zone (null), jamais 0 implicite.
 */
export function normaliserZone(body: any): { zone?: Partial<IZoneLivraison>, erreur?: string } {
    const ville = String(body?.ville ?? '').trim()
    if (!ville) return { erreur: "La ville est obligatoire." }
    const z: any = {
        ville,
        province: String(body?.province ?? '').trim() || null,
        est_entrepot: Boolean(body?.est_entrepot),
        nom_entrepot: String(body?.nom_entrepot ?? '').trim() || null,
        adresse_entrepot: String(body?.adresse_entrepot ?? '').trim() || null,
        telephone: String(body?.telephone ?? '').trim() || null,
        actif: body?.actif === undefined ? true : Boolean(body.actif),
        ordre: Number.isFinite(Number(body?.ordre)) ? Number(body.ordre) : 0,
    }
    for (const c of CHAMPS_MONTANT) {
        const brut = body?.[c]
        if (brut === null || brut === undefined || brut === '') { z[c] = c === 'prix_kg' ? 0 : null; continue }
        const n = Number(brut)
        if (!Number.isFinite(n) || n < 0) return { erreur: `Montant invalide pour ${c} : doit être un nombre positif ou vide.` }
        z[c] = n
    }
    if (z.est_entrepot && !z.nom_entrepot) z.nom_entrepot = `Entrepôt de ${ville}`
    if (!z.est_entrepot) z.forfait_entrepot = null
    const min = Number(body?.delai_min_jours ?? 1), max = Number(body?.delai_max_jours ?? min)
    if (!Number.isInteger(min) || min < 0 || !Number.isInteger(max) || max < min) return { erreur: "Délai invalide : jours entiers, maximum ≥ minimum." }
    z.delai_min_jours = min
    z.delai_max_jours = max
    // Transport par emballage : { id_emballage: prix CDF par sac } (vide = au poids).
    let t: any = body?.tarifs_emballage
    if (typeof t === 'string') { try { t = JSON.parse(t) } catch { return { erreur: "Tarifs par emballage illisibles." } } }
    const tarifs: Record<string, number> = {}
    if (t && typeof t === 'object' && !Array.isArray(t)) {
        for (const [k, v] of Object.entries(t)) {
            if (v === null || v === undefined || v === '') continue
            const n = Number(v)
            if (!(Number(k) > 0) || !Number.isFinite(n) || n < 0) return { erreur: "Tarif par emballage invalide : nombre positif ou vide." }
            if (n > 0) tarifs[String(Number(k))] = n
        }
    }
    z.tarifs_emballage = Object.keys(tarifs).length ? tarifs : null
    if (modalitesDisponibles(z).length === 0) return { erreur: "Renseignez au moins un forfait (entrepôt, proximité ou domicile) pour que la zone soit utilisable." }
    return { zone: z }
}

const auditer = (req: Request, action: string, id: number | null, avant: any, apres: any) => {
    const { currentuser } = req as any
    Services.enregistrerAudit({ entite: 'zoneslivraison', id_entite: id, action, acteur_id: currentuser?.__id, avant, apres, contexte: 'Tarifs transport' })
}

export const __controllerZonesLivraison = {
    /**
     * Public (panier e-commerce) : zones actives, modalités proposées et
     * niveaux de service (Standard, Express…) qui desservent chaque zone.
     */
    listePublique: async (_req: Request, res: Response) => {
        try {
            const [zones, services] = await Promise.all([
                ZonesLivraison.findAll({ where: { actif: true }, order: [['est_entrepot', 'DESC'], ['ordre', 'ASC'], ['ville', 'ASC']] }),
                Typelivraisons.findAll({ order: [['frais_livraison', 'ASC']] }),
            ])
            const svc = services.map((s) => s.toJSON() as any)
            const rows = zones.map((z) => {
                const zone = z.toJSON() as any
                return {
                    ...zone,
                    tarifs_emballage: Object.fromEntries(tarifsEmballage(zone)),
                    modalites: modalitesDisponibles(zone),
                    services: svc.filter((s) => serviceDessertZone(s, zone)).map((s) => ({
                        id: s.id, type: String(s.type ?? '').trim(), description: s.description, frais_livraison: Number(s.frais_livraison) || 0,
                        unite_tarif: s.unite_tarif || 'forfait',
                    })),
                }
            })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Public : lieux connus (villes de livraison, centres de collecte des
     * coopératives, départs/arrivées des trajets) - proposés à la saisie du
     * centre de collecte (POS) et des trajets (transporteurs) pour que les
     * mêmes noms soient utilisés des deux côtés.
     */
    lieux: async (_req: Request, res: Response) => {
        try {
            const [zones, coops, transporteurs] = await Promise.all([
                ZonesLivraison.findAll({ attributes: ['ville'], raw: true }),
                Cooperatives.findAll({ where: { centre_collecte_ville: { [Op.ne]: null } } as any, attributes: ['centre_collecte_ville'], raw: true }),
                Transporteurs.findAll({ where: { statut: 'active' }, attributes: ['trajets'] }),
            ])
            const noms: unknown[] = [
                ...(zones as any[]).map((z) => z.ville),
                ...(coops as any[]).map((c) => c.centre_collecte_ville),
                ...transporteurs.flatMap((t: any) => (t.trajets || []).flatMap((tr: any) => [tr?.depart, tr?.arrivee])),
            ]
            return Responder(res, HttpStatusCode.Ok, { lieux: lieuxDistincts(noms) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Admin : toutes les zones (actives ou non) avec contrôle de cohérence. */
    listeAdmin: async (_req: Request, res: Response) => {
        try {
            const [zones, services, produitsEmb] = await Promise.all([
                ZonesLivraison.findAll({ order: [['est_entrepot', 'DESC'], ['ordre', 'ASC'], ['ville', 'ASC']] }),
                Typelivraisons.findAll(),
                Produits.findAll({ where: { id_emballage: { [Op.ne]: null } } as any, attributes: ['id_emballage'], raw: true }),
            ])
            // Emballages réellement vendus : chacun devrait avoir un tarif par zone.
            const idsVendus = Array.from(new Set((produitsEmb as any[]).map((p) => Number(p.id_emballage))))
            const vendus = idsVendus.length ? (await Emballages.findAll({ where: { id: idsVendus }, attributes: ['id', 'nom'] })).map((e) => e.toJSON() as any) : []
            const svc = services.map((s) => s.toJSON() as any)
            const rows = zones.map((z) => {
                const zone = z.toJSON() as any
                const desservie = svc.filter((s) => serviceDessertZone(s, zone))
                const alertes: string[] = []
                if (desservie.length === 0) alertes.push("Aucun niveau de service (Standard, Express…) ne dessert cette ville : les clients ne pourront pas la choisir.")
                const tarifs = tarifsEmballage(zone)
                const sansTarif = vendus.filter((e) => !tarifs.has(Number(e.id))).map((e) => e.nom)
                if (sansTarif.length) alertes.push(`Pas de tarif par sac pour : ${sansTarif.join(', ')} — acheminés au poids (prix au kg).`)
                if (!Number(zone.prix_kg)) alertes.push("Prix au kg à 0 : l'acheminement au poids est gratuit pour cette zone.")
                return { ...zone, tarifs_emballage: Object.fromEntries(tarifs), modalites: modalitesDisponibles(zone), services: desservie.map((s) => s.type), alertes }
            })
            // Villes citées par les services mais sans zone configurée.
            const villesZones = new Set(rows.map((r) => r.ville.toLowerCase()))
            const villesSansZone = Array.from(new Set(svc.flatMap((s) => lieuxLivraison(s.lieux).map((l) => l.split(' - ')[0].trim()))))
                .filter((v) => v && !villesZones.has(v.toLowerCase()))
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows, villes_sans_zone: villesSansZone })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    ajouter: async (req: Request, res: Response) => {
        const { zone, erreur } = normaliserZone(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const existe = await ZonesLivraison.findOne({ where: { ville: zone!.ville } })
            if (existe) return Responder(res, HttpStatusCode.Conflict, `Une zone existe déjà pour ${zone!.ville}.`)
            const cree = await ZonesLivraison.create({ ...(zone as any), createdby: (req as any).currentuser?.__id })
            auditer(req, 'creation', (cree as any).id, null, cree.toJSON())
            return Responder(res, HttpStatusCode.Created, cree)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    modifier: async (req: Request, res: Response) => {
        const { id } = req.params
        const { zone, erreur } = normaliserZone(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const z = await ZonesLivraison.findOne({ where: { id } })
            if (!z) return Responder(res, HttpStatusCode.NotFound, "Zone introuvable.")
            const doublon = await ZonesLivraison.findOne({ where: { ville: zone!.ville, id: { [Op.ne]: id } } })
            if (doublon) return Responder(res, HttpStatusCode.Conflict, `Une autre zone existe déjà pour ${zone!.ville}.`)
            const avant = z.toJSON()
            await z.update(zone as any)
            auditer(req, 'modification', Number(id), avant, z.toJSON())
            return Responder(res, HttpStatusCode.Ok, z)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    supprimer: async (req: Request, res: Response) => {
        const { id } = req.params
        try {
            const z = await ZonesLivraison.findOne({ where: { id } })
            if (!z) return Responder(res, HttpStatusCode.NotFound, "Zone introuvable.")
            const avant = z.toJSON()
            await z.destroy()
            auditer(req, 'suppression', Number(id), avant, null)
            return Responder(res, HttpStatusCode.Ok, "Zone supprimée.")
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
