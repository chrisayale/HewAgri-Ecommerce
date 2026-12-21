import { Request, Response } from "express";
import { Op } from "sequelize";
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { fillphone } from "../__helpers/helper.fillphone";
import {
    accepteOffres, CONDITIONS_LIVRAISON, CONDITIONS_PAIEMENT, DEVISES_DEMANDE, MAX_DEMANDES_OUVERTES, messageNouvelleDemande,
    messageNouvelleOffre, messageOffreRetenue, MODES_PAIEMENT, normaliserDemande, normaliserOffre, referenceDemande,
    statutEffectif, UNITES_DEMANDE, VALIDITE_MAX_JOURS,
} from "../__helpers/helper.demandesachat";
import { DemandesAchat, OffresDemande } from "../__models/model.demandesachat";
import { Cooperatives } from "../__models/model.cooperatives";
import { Produits } from "../__models/model.produits";
import { Users } from "../__models/model.users";
import { ZonesLivraison } from "../__models/model.zoneslivraison";
import { Services } from "../__services/serives.all";

const brut = (r: any) => (r?.toJSON ? r.toJSON() : r)
const nomComplet = (u: any) => [u?.prenom, u?.nom, u?.postnom].filter(Boolean).join(' ').trim()

/** Coopérative ACTIVE de l'appelant (POS) - même règle que controller.preparationscommande.ts. */
function cooperativeAppelant(req: Request): number | undefined {
    const { currentuser } = req as any
    const roles: number[] = currentuser?.roles || []
    if (roles.includes(1)) return parseInt((req.body?.id_cooperative || req.query.id_cooperative) as any) || currentuser?.id_cooperative
    return currentuser?.id_cooperative
}

/** Vue d'une demande (statut effectif : une demande ouverte dépassée est « expirée »). */
const vueDemande = (d: any, now = new Date()) => ({ ...d, quantite: Number(d.quantite), prix_unitaire: Number(d.prix_unitaire), statut: statutEffectif(d, now) })

/**
 * Prévient toutes les coopératives actives (WhatsApp ou SMS selon le réglage
 * des notifications). En arrière-plan, une à une ; ne lève jamais d'erreur.
 */
async function notifierCooperatives(demande: any): Promise<void> {
    try {
        const coops = ((await Cooperatives.findAll({ where: { statut: 'active', phone: { [Op.ne]: null } } as any, attributes: ['id', 'phone'] })) || []).map(brut)
        const numeros = Array.from(new Set(coops.map((c: any) => String(c.phone || '').trim()).filter((p: string) => p.replace(/\D/g, '').length >= 9)))
        const contenu = messageNouvelleDemande(demande)
        let n = 0
        for (const to of numeros) {
            try {
                await Services.onSendSMS({ to: fillphone({ phone: to }), content: contenu, is_flash: false, nature: 'notification', contexte: 'demande_achat', reference: demande.reference })
                n++
            } catch { /* une coopérative injoignable n'empêche pas les autres */ }
        }
        await DemandesAchat.update({ nb_notifies: n } as any, { where: { id: demande.id } })
    } catch (e) {
        log('Notification des coopératives (demande d\'achat) impossible ==> ', (e as any)?.message)
    }
}

export const __controllerDemandesAchat = {
    /** Public : listes du formulaire (produits du catalogue, unités, conditions, villes). */
    references: async (req: Request, res: Response) => {
        try {
            const [produits, zones] = await Promise.all([
                Produits.findAll({ attributes: ['id', 'produit', 'image', 'unite_mesure'], order: [['produit', 'ASC']] }),
                ZonesLivraison.findAll({ where: { actif: true }, attributes: ['id', 'ville', 'province', 'est_entrepot', 'nom_entrepot'], order: [['ordre', 'ASC'], ['ville', 'ASC']] }),
            ])
            return Responder(res, HttpStatusCode.Ok, {
                produits: (produits || []).map(brut).map((p: any) => ({ id: p.id, produit: p.produit, image: p.image, unite: p.unite_mesure })),
                zones: (zones || []).map(brut),
                unites: Object.fromEntries(Object.entries(UNITES_DEMANDE).map(([k, v]) => [k, v[0]])),
                conditions_livraison: CONDITIONS_LIVRAISON, conditions_paiement: CONDITIONS_PAIEMENT, modes_paiement: MODES_PAIEMENT,
                devises: DEVISES_DEMANDE, validite_max_jours: VALIDITE_MAX_JOURS,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Les listes du formulaire n'ont pas pu être chargées.")
        }
    },

    /* ------------------------------ Client ------------------------------ */

    creer: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous pour publier une demande d'achat.")
        try {
            const idProduit = Number(req.body?.id_produit) > 0 ? Number(req.body.id_produit) : null
            const produitCatalogue = idProduit ? brut(await Produits.findOne({ where: { id: idProduit }, attributes: ['id', 'produit'] })) : null
            const r = normaliserDemande(req.body, { produitCatalogue })
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            const ouvertes = await DemandesAchat.count({ where: { id_client: currentuser.__id, statut: 'ouverte', date_limite: { [Op.gt]: new Date() } } as any })
            if (ouvertes >= MAX_DEMANDES_OUVERTES) return Responder(res, HttpStatusCode.Conflict, `Vous avez déjà ${ouvertes} demandes ouvertes : clôturez-en une avant d'en publier une autre.`)
            const client = brut(await Users.findOne({ where: { id: currentuser.__id }, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone'] }))
            const cree = await DemandesAchat.create({
                ...r.demande!, id_client: currentuser.__id, client_nom: nomComplet(client) || 'Client HewAgri', client_phone: client?.phone || null, statut: 'ouverte',
            } as any)
            const reference = referenceDemande(Number((cree as any).id))
            await cree.update({ reference } as any)
            const demande = vueDemande(brut(cree))
            notifierCooperatives(demande).then(() => { }).catch(() => { })
            return Responder(res, HttpStatusCode.Created, demande)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "La demande n'a pas pu être publiée. Réessayez dans un instant.")
        }
    },

    /** Demandes du client connecté, avec les offres reçues (contact de la coopérative révélé si l'offre est retenue). */
    mesDemandes: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous pour voir vos demandes d'achat.")
        try {
            const demandes = ((await DemandesAchat.findAll({ where: { id_client: currentuser.__id }, order: [['id', 'DESC']], limit: 100 })) || []).map(brut)
            const ids = demandes.map((d: any) => d.id)
            const offres = ids.length ? ((await OffresDemande.findAll({ where: { id_demande: ids, statut: { [Op.ne]: 'retiree' } } as any, order: [['prix_unitaire', 'ASC']] })) || []).map(brut) : []
            const idsCoops = Array.from(new Set(offres.map((o: any) => o.id_cooperative)))
            const coops = new Map((idsCoops.length ? ((await Cooperatives.findAll({ where: { id: idsCoops }, attributes: ['id', 'cooperative', 'sigle', 'logo', 'phone', 'adresse', 'centre_collecte_ville', 'isformel'] })) || []) : []).map(brut).map((c: any) => [Number(c.id), c]))
            const now = new Date()
            return Responder(res, HttpStatusCode.Ok, {
                rows: demandes.map((d: any) => ({
                    ...vueDemande(d, now),
                    offres: offres.filter((o: any) => o.id_demande === d.id).map((o: any) => {
                        const c: any = coops.get(Number(o.id_cooperative)) || {}
                        const retenue = o.statut === 'retenue'
                        return {
                            id: o.id, statut: o.statut, quantite: Number(o.quantite), prix_unitaire: Number(o.prix_unitaire), delai_livraison_jours: o.delai_livraison_jours,
                            message: o.message, createdAt: o.createdAt, updatedAt: o.updatedAt,
                            cooperative: { id: c.id, nom: c.cooperative, sigle: c.sigle, logo: c.logo, ville: c.centre_collecte_ville || c.adresse || null, formelle: Number(c.isformel) === 1, telephone: retenue ? c.phone || null : null },
                        }
                    }),
                })),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Vos demandes n'ont pas pu être chargées.")
        }
    },

    annuler: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const d = await DemandesAchat.findOne({ where: { id: req.params.id, id_client: currentuser?.__id } })
            if (!d) return Responder(res, HttpStatusCode.NotFound, "Demande introuvable.")
            if (brut(d).statut !== 'ouverte') return Responder(res, HttpStatusCode.NotAcceptable, "Seule une demande ouverte peut être annulée.")
            await d.update({ statut: 'annulee' } as any)
            return Responder(res, HttpStatusCode.Ok, vueDemande(brut(d)))
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "La demande n'a pas pu être annulée.")
        }
    },

    /** Le client retient une offre : demande attribuée, coopérative prévenue avec le contact du client. */
    retenirOffre: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const d = await DemandesAchat.findOne({ where: { id: req.params.id, id_client: currentuser?.__id } })
            if (!d) return Responder(res, HttpStatusCode.NotFound, "Demande introuvable.")
            const dj = brut(d)
            // Une demande expirée garde ses offres : le client peut encore en retenir une.
            if (dj.statut !== 'ouverte') return Responder(res, HttpStatusCode.NotAcceptable, "Cette demande est déjà attribuée ou annulée.")
            const offre = await OffresDemande.findOne({ where: { id: req.params.idoffre, id_demande: dj.id } })
            if (!offre || brut(offre).statut !== 'envoyee') return Responder(res, HttpStatusCode.NotAcceptable, "Cette offre n'est plus disponible.")
            await offre.update({ statut: 'retenue' } as any)
            await OffresDemande.update({ statut: 'non_retenue' } as any, { where: { id_demande: dj.id, id: { [Op.ne]: brut(offre).id }, statut: 'envoyee' } as any })
            await d.update({ statut: 'attribuee', id_offre_retenue: brut(offre).id } as any)
            const coop = brut(await Cooperatives.findOne({ where: { id: brut(offre).id_cooperative }, attributes: ['id', 'cooperative', 'phone'] }))
            if (coop?.phone) {
                Services.onSendSMS({
                    to: fillphone({ phone: coop.phone }), is_flash: false, nature: 'notification', contexte: 'demande_achat', reference: dj.reference,
                    content: messageOffreRetenue({ reference: dj.reference, client: dj.client_nom, telephone: dj.client_phone, produit: dj.produit }),
                }).then(() => { }).catch(() => { })
            }
            return Responder(res, HttpStatusCode.Ok, { demande: vueDemande(brut(d)), cooperative: { nom: coop?.cooperative, telephone: coop?.phone || null } })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "L'offre n'a pas pu être retenue.")
        }
    },

    /* ---------------------------- Coopérative --------------------------- */

    /** POS : demandes ouvertes + celles où la coopérative a répondu ; « nouvelle » = publiée depuis la dernière visite. */
    listePOS: async (req: Request, res: Response) => {
        const id_cooperative = cooperativeAppelant(req)
        if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
        try {
            const now = new Date()
            const [coop, mesOffres] = await Promise.all([
                Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'demandes_vues_le'] }),
                OffresDemande.findAll({ where: { id_cooperative } }),
            ])
            const offres = (mesOffres || []).map(brut)
            const idsAvecOffre = offres.map((o: any) => o.id_demande)
            const demandes = ((await DemandesAchat.findAll({
                where: { [Op.or]: [{ statut: 'ouverte', date_limite: { [Op.gt]: now } }, ...(idsAvecOffre.length ? [{ id: idsAvecOffre }] : [])] } as any,
                order: [['id', 'DESC']], limit: 200,
            })) || []).map(brut)
            const ids = demandes.map((d: any) => d.id)
            const toutes = ids.length ? ((await OffresDemande.findAll({ where: { id_demande: ids, statut: { [Op.ne]: 'retiree' } } as any, attributes: ['id_demande', 'prix_unitaire'] })) || []).map(brut) : []
            const vu = brut(coop)?.demandes_vues_le ? new Date(brut(coop).demandes_vues_le).getTime() : 0
            const rows = demandes.map((d: any) => {
                const concurrentes = toutes.filter((o: any) => o.id_demande === d.id)
                const mienne = offres.find((o: any) => o.id_demande === d.id) || null
                const v = vueDemande(d, now)
                return {
                    id: v.id, reference: v.reference, produit: v.produit, id_produit: v.id_produit, description: v.description, quantite: v.quantite, unite: v.unite,
                    prix_unitaire: v.prix_unitaire, devise: v.devise, lieu_livraison: v.lieu_livraison, conditions_livraison: v.conditions_livraison,
                    date_livraison: v.date_livraison, conditions_paiement: v.conditions_paiement, acompte_pct: v.acompte_pct, delai_paiement_jours: v.delai_paiement_jours,
                    modes_paiement: v.modes_paiement, date_limite: v.date_limite, statut: v.statut, createdAt: v.createdAt,
                    // Identité complète du client seulement si l'offre de CETTE coopérative est retenue.
                    client: mienne?.statut === 'retenue' ? { nom: v.client_nom, telephone: v.client_phone, adresse: v.adresse_livraison } : { nom: String(v.client_nom || 'Client').split(' ')[0] },
                    nouvelle: v.statut === 'ouverte' && !mienne && new Date(v.createdAt).getTime() > vu,
                    nb_offres: concurrentes.length,
                    ma_offre: mienne ? { id: mienne.id, statut: mienne.statut, quantite: Number(mienne.quantite), prix_unitaire: Number(mienne.prix_unitaire), delai_livraison_jours: mienne.delai_livraison_jours, message: mienne.message, updatedAt: mienne.updatedAt } : null,
                }
            })
            return Responder(res, HttpStatusCode.Ok, {
                rows,
                synthese: {
                    ouvertes: rows.filter((r: any) => r.statut === 'ouverte').length,
                    nouvelles: rows.filter((r: any) => r.nouvelle).length,
                    mes_offres: rows.filter((r: any) => r.ma_offre && r.ma_offre.statut === 'envoyee').length,
                    gagnees: rows.filter((r: any) => r.ma_offre?.statut === 'retenue').length,
                },
                conditions_livraison: CONDITIONS_LIVRAISON, conditions_paiement: CONDITIONS_PAIEMENT, modes_paiement: MODES_PAIEMENT,
                unites: Object.fromEntries(Object.entries(UNITES_DEMANDE).map(([k, v]) => [k, v[0]])),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Les demandes d'achat n'ont pas pu être chargées.")
        }
    },

    /** POS : nombre de nouvelles demandes (badge de l'accueil). */
    compteurPOS: async (req: Request, res: Response) => {
        const id_cooperative = cooperativeAppelant(req)
        if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
        try {
            const coop = brut(await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'demandes_vues_le'] }))
            const repondues = ((await OffresDemande.findAll({ where: { id_cooperative }, attributes: ['id_demande'] })) || []).map((o: any) => brut(o).id_demande)
            const where: any = { statut: 'ouverte', date_limite: { [Op.gt]: new Date() } }
            if (coop?.demandes_vues_le) where.createdAt = { [Op.gt]: new Date(coop.demandes_vues_le) }
            if (repondues.length) where.id = { [Op.notIn]: repondues }
            const [nouvelles, ouvertes] = await Promise.all([
                DemandesAchat.count({ where }),
                DemandesAchat.count({ where: { statut: 'ouverte', date_limite: { [Op.gt]: new Date() } } as any }),
            ])
            return Responder(res, HttpStatusCode.Ok, { nouvelles, ouvertes })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le compteur n'a pas pu être chargé.")
        }
    },

    marquerVues: async (req: Request, res: Response) => {
        const id_cooperative = cooperativeAppelant(req)
        if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
        try {
            await Cooperatives.update({ demandes_vues_le: new Date() } as any, { where: { id: id_cooperative } })
            return Responder(res, HttpStatusCode.Ok, { vues: true })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** POS : envoyer ou modifier l'offre de la coopérative (tant que la demande est ouverte). */
    envoyerOffre: async (req: Request, res: Response) => {
        const id_cooperative = cooperativeAppelant(req)
        if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
        const { currentuser } = req as any
        try {
            const d = brut(await DemandesAchat.findOne({ where: { id: req.params.id } }))
            if (!d) return Responder(res, HttpStatusCode.NotFound, "Demande introuvable.")
            if (!accepteOffres(d)) return Responder(res, HttpStatusCode.NotAcceptable, "Cette demande n'accepte plus d'offres (attribuée, annulée ou date limite passée).")
            const r = normaliserOffre(req.body, d)
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            const existante = await OffresDemande.findOne({ where: { id_demande: d.id, id_cooperative } })
            const nouvelle = !existante || brut(existante).statut === 'retiree'
            if (existante) await existante.update({ ...r.offre!, statut: 'envoyee', createdby: currentuser?.__id ?? null } as any)
            const offre = existante || await OffresDemande.create({ ...r.offre!, id_demande: d.id, id_cooperative, statut: 'envoyee', createdby: currentuser?.__id ?? null } as any)
            if (nouvelle && d.client_phone) {
                const coop = brut(await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['cooperative', 'sigle'] }))
                Services.onSendSMS({
                    to: fillphone({ phone: d.client_phone }), is_flash: false, nature: 'notification', contexte: 'demande_achat', reference: d.reference,
                    content: messageNouvelleOffre({ reference: d.reference, cooperative: coop?.sigle || coop?.cooperative || 'Une coopérative', unite: d.unite, devise: d.devise, ...r.offre! }),
                }).then(() => { }).catch(() => { })
            }
            return Responder(res, nouvelle ? HttpStatusCode.Created : HttpStatusCode.Ok, brut(offre))
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Votre offre n'a pas pu être envoyée.")
        }
    },

    retirerOffre: async (req: Request, res: Response) => {
        const id_cooperative = cooperativeAppelant(req)
        if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
        try {
            const d = brut(await DemandesAchat.findOne({ where: { id: req.params.id } }))
            if (!d) return Responder(res, HttpStatusCode.NotFound, "Demande introuvable.")
            const offre = await OffresDemande.findOne({ where: { id_demande: d.id, id_cooperative } })
            if (!offre || brut(offre).statut !== 'envoyee') return Responder(res, HttpStatusCode.NotAcceptable, "Aucune offre en cours à retirer.")
            if (!accepteOffres(d)) return Responder(res, HttpStatusCode.NotAcceptable, "La demande est close : l'offre ne peut plus être retirée.")
            await offre.update({ statut: 'retiree' } as any)
            return Responder(res, HttpStatusCode.Ok, brut(offre))
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "L'offre n'a pas pu être retirée.")
        }
    },
}
