import { Request, Response } from "express";
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { libelleCentre, normaliserCentre, normaliserTrajetReseau, resoudreTrajets, TrajetResolu, TYPES_CENTRE } from "../__helpers/helper.centres";
import { lireTrajets } from "../__helpers/helper.partenaires";
import { Centres, TrajetsReseau } from "../__models/model.centres";
import { Cooperatives } from "../__models/model.cooperatives";
import { Transporteurs } from "../__models/model.transporteurs";
import { ZonesLivraison } from "../__models/model.zoneslivraison";

const brut = (r: any) => (r?.toJSON ? r.toJSON() : r)

/**
 * Trajets de l'admin, centres et ville résolus (helper.centres.ts). Utilisé
 * par la liste publique (formulaire transporteur) et pour valider les prix
 * envoyés par un transporteur (controller.transporteurs.ts).
 */
export async function chargerReseau({ actifs }: { actifs: boolean }): Promise<TrajetResolu[]> {
    const [trajets, centres, zones] = await Promise.all([
        TrajetsReseau.findAll(actifs ? { where: { actif: true } } : {}),
        Centres.findAll(),
        ZonesLivraison.findAll({ attributes: ['id', 'ville', 'est_entrepot', 'nom_entrepot', 'adresse_entrepot'] }),
    ])
    const r = resoudreTrajets({ trajets: (trajets || []).map(brut), centres: (centres || []).map(brut), zones: (zones || []).map(brut) })
    return actifs ? r.filter((t) => t.actif) : r
}

/**
 * Réseau logistique défini par l'administrateur : centres de collecte, de
 * récupération de la production et de déchargement (nom, ville ou cité,
 * adresse exacte) et trajets d'un centre vers une ville avec entrepôt.
 * Les coopératives choisissent leur centre (POS), les transporteurs
 * choisissent un trajet et fixent seulement leur prix.
 */
export const __controllerCentres = {
    /** Public : centres actifs (choix du centre par la coopérative dans le POS). */
    listePublique: async (req: Request, res: Response) => {
        try {
            const rows = await Centres.findAll({ where: { actif: true }, order: [['ville', 'ASC'], ['nom', 'ASC']] })
            return Responder(res, HttpStatusCode.Ok, {
                types: TYPES_CENTRE,
                rows: (rows || []).map(brut).map((c: any) => ({
                    id: c.id, nom: c.nom, type: c.type, ville: c.ville, province: c.province, adresse: c.adresse, telephone: c.telephone, libelle: libelleCentre(c),
                })),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Les centres n'ont pas pu être chargés.")
        }
    },

    /** Public : trajets disponibles (formulaire « Devenir transporteur », espace transporteur). */
    trajetsPublics: async (req: Request, res: Response) => {
        try {
            return Responder(res, HttpStatusCode.Ok, { rows: await chargerReseau({ actifs: true }) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Les trajets n'ont pas pu être chargés.")
        }
    },

    /** Admin : centres et trajets, avec leur utilisation (coopératives, transporteurs). */
    listeAdmin: async (req: Request, res: Response) => {
        try {
            const [centres, reseau, coops, transporteurs] = await Promise.all([
                Centres.findAll({ order: [['ville', 'ASC'], ['nom', 'ASC']] }),
                chargerReseau({ actifs: false }),
                Cooperatives.findAll({ attributes: ['id', 'cooperative', 'sigle', 'id_centre_collecte'], raw: true }),
                Transporteurs.findAll({ where: { statut: ['active', 'en_attente'] }, attributes: ['id', 'nom', 'statut', 'trajets'] }),
            ])
            const coopsParCentre = new Map<number, string[]>()
            for (const c of (coops || []) as any[]) {
                const id = Number(c.id_centre_collecte)
                if (id) coopsParCentre.set(id, [...(coopsParCentre.get(id) || []), c.sigle || c.cooperative])
            }
            const offres = new Map<number, { transporteur: string, statut: string, prix: number, unite: string, devise: string, actif: boolean }[]>()
            for (const t of (transporteurs || []).map(brut) as any[]) {
                for (const tarif of lireTrajets(t.trajets)) {
                    const id = Number(tarif?.id_trajet)
                    if (id) offres.set(id, [...(offres.get(id) || []), { transporteur: t.nom, statut: t.statut, prix: tarif.prix, unite: tarif.unite, devise: tarif.devise, actif: tarif.actif !== false }])
                }
            }
            return Responder(res, HttpStatusCode.Ok, {
                types: TYPES_CENTRE,
                centres: (centres || []).map(brut).map((c: any) => ({ ...c, cooperatives: coopsParCentre.get(Number(c.id)) || [] })),
                trajets: reseau.map((t) => ({ ...t, offres: offres.get(t.id) || [] })),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le réseau logistique n'a pas pu être chargé.")
        }
    },

    enregistrerCentre: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const r = normaliserCentre(req.body)
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        const { currentuser } = req as any
        try {
            if (id) {
                const centre = await Centres.findOne({ where: { id } })
                if (!centre) return Responder(res, HttpStatusCode.NotFound, "Centre introuvable.")
                await centre.update(r.centre as any)
                // Les coopératives rattachées gardent une copie de la ville et de l'adresse.
                await Cooperatives.update({ centre_collecte_ville: r.centre!.ville, centre_collecte_adresse: r.centre!.adresse } as any, { where: { id_centre_collecte: id } as any })
                return Responder(res, HttpStatusCode.Ok, centre)
            }
            const cree = await Centres.create({ ...r.centre!, createdby: currentuser?.__id ?? null })
            return Responder(res, HttpStatusCode.Created, cree)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le centre n'a pas pu être enregistré.")
        }
    },

    /** Un centre utilisé (trajet, coopérative) ne se supprime pas : on le désactive. */
    supprimerCentre: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const centre = await Centres.findOne({ where: { id } })
            if (!centre) return Responder(res, HttpStatusCode.NotFound, "Centre introuvable.")
            const [trajets, coops] = await Promise.all([
                TrajetsReseau.count({ where: { id_centre_depart: id } }).then(async (n) => n + await TrajetsReseau.count({ where: { id_centre_arrivee: id } })),
                Cooperatives.count({ where: { id_centre_collecte: id } as any }),
            ])
            if (trajets || coops)
                return Responder(res, HttpStatusCode.Conflict, `Ce centre est utilisé (${[trajets ? `${trajets} trajet(s)` : '', coops ? `${coops} coopérative(s)` : ''].filter(Boolean).join(', ')}). Désactivez-le plutôt.`)
            await centre.destroy()
            return Responder(res, HttpStatusCode.Ok, "Centre supprimé.")
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le centre n'a pas pu être supprimé.")
        }
    },

    enregistrerTrajet: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const r = normaliserTrajetReseau(req.body)
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        const t = r.trajet!
        const { currentuser } = req as any
        try {
            const [depart, zone, point] = await Promise.all([
                Centres.findOne({ where: { id: t.id_centre_depart } }),
                ZonesLivraison.findOne({ where: { id: t.id_zone_arrivee } }),
                t.id_centre_arrivee ? Centres.findOne({ where: { id: t.id_centre_arrivee } }) : Promise.resolve(null),
            ])
            if (!depart) return Responder(res, HttpStatusCode.NotAcceptable, "Centre de départ introuvable.")
            if (!zone) return Responder(res, HttpStatusCode.NotAcceptable, "Ville d'arrivée introuvable.")
            if (t.id_centre_arrivee && !point) return Responder(res, HttpStatusCode.NotAcceptable, "Point de déchargement introuvable.")
            const doublon = await TrajetsReseau.findOne({ where: { id_centre_depart: t.id_centre_depart, id_zone_arrivee: t.id_zone_arrivee } })
            if (doublon && Number((doublon as any).id) !== Number(id))
                return Responder(res, HttpStatusCode.Conflict, `Le trajet ${libelleCentre(brut(depart))} → ${(zone as any).ville} existe déjà.`)
            if (id) {
                const trajet = await TrajetsReseau.findOne({ where: { id } })
                if (!trajet) return Responder(res, HttpStatusCode.NotFound, "Trajet introuvable.")
                await trajet.update(t as any)
                return Responder(res, HttpStatusCode.Ok, trajet)
            }
            const cree = await TrajetsReseau.create({ ...t, createdby: currentuser?.__id ?? null })
            return Responder(res, HttpStatusCode.Created, cree)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le trajet n'a pas pu être enregistré.")
        }
    },

    /** Les prix des transporteurs sur un trajet supprimé ne sont plus proposés (helper.trajets.ts tarifsSurReseau). */
    supprimerTrajet: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const trajet = await TrajetsReseau.findOne({ where: { id } })
            if (!trajet) return Responder(res, HttpStatusCode.NotFound, "Trajet introuvable.")
            await trajet.destroy()
            return Responder(res, HttpStatusCode.Ok, "Trajet supprimé.")
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le trajet n'a pas pu être supprimé.")
        }
    },
}
