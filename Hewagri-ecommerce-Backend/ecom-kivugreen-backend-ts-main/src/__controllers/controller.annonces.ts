/**
 * Espace annonceur : parcelles et matériel agricole, à vendre ou à louer.
 *  - visiteurs : liste et détail des annonces en ligne, demande « Devenir annonceur » ;
 *  - annonceur validé : ses annonces, leurs photos, le paiement de la visibilité ;
 *  - administration : demandes, modération des annonces, tarifs, paiements.
 * Règles : helper.annonces.ts. Publication après paiement : service.annonces.ts.
 */
import { NextFunction, Request, Response } from 'express'
import { literal, Op, WhereOptions } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import { log } from 'console'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { connect } from '../__databases/connecte'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { fillphone } from '../__helpers/helper.fillphone'
import { hashPWD } from '../__helpers/helper.passwords'
import { generateFilename, randomLongNumber } from '../__helpers/helper.random'
import { genererCodeChiffres, pinTropSimple } from '../__helpers/helper.verroupin'
import { analyserTelephoneMobileMoney } from '../__helpers/helper.checkout'
import { Services } from '../__services/serives.all'
import { Payements } from '../__services/services.payements'
import { notifierPublication, verifierPaiementAnnonce } from '../__services/service.annonces'
import { Users } from '../__models/model.users'
import { Hasroles } from '../__models/model.hasroles'
import { Configs } from '../__models/model.configs'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { Annonces, Annonceurs, PaiementsAnnonces, TarifsVisibilite } from '../__models/model.annonces'
import {
    ACCES_EAU, ACCES_ROUTE, CATEGORIES_MATERIEL, CULTURES_ANNONCE, ETATS_MATERIEL, LIBELLES_STATUTS_ANNONCE, MAX_IMAGES, OPERATIONS, TITRES_PARCELLE,
    TRIS, TYPES_ANNONCE, TYPES_SOL, UNITES_LOCATION, libelleDuree, lireListeJSON, lireObjetJSON, messageCompteAnnonceur, normaliserAnnonce,
    normaliserDemandeAnnonceur, normaliserTarifVisibilite, raisonNonPublicible, referenceAnnonce, statutEffectif,
} from '../__helpers/helper.annonces'

export const ROLE_ANNONCEUR = 10
const DOSSIER_IMAGES = 'src/__assets/as_assets'
const PAR_PAGE = 12
/** Délai pendant lequel on ne relance pas une demande de paiement déjà envoyée au téléphone. */
const DELAI_RELANCE_MS = 90 * 1000
/** Au-delà, un paiement jamais confirmé n'est plus affiché comme « en attente ». */
const DUREE_ATTENTE_MS = 24 * 3600 * 1000

const moi = (req: Request) => Number((req as any).currentuser?.__id) || null
const entier = (v: any) => { const x = Number(v); return Number.isInteger(x) && x > 0 ? x : null }
const texte = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const parId = (rows: any[], cle = 'id') => new Map(rows.map((r) => [Number(r[cle]), r]))
const echec = (res: Response, error: any, message: string) => { log(error); return Responder(res, HttpStatusCode.InternalServerError, message) }

const tarifVue = (t: any) => ({ id: t.id, mois: t.mois, prix: Number(t.prix), devise: t.devise, actif: Boolean(t.actif) })
const annonceurVue = (a: any) => ({
    id: a.id, nom: a.nom, contact_nom: a.contact_nom, phone: a.phone, email: a.email, adresse: a.adresse, activite: a.activite,
    statut: a.statut, motif_rejet: a.motif_rejet, a_un_compte: Boolean(a.id_user), createdAt: a.createdAt, date_traitement: a.date_traitement,
})

async function lieuxDe(annonces: any[]) {
    const ids = (cle: string) => Array.from(new Set(annonces.map((a) => a[cle]).filter(Boolean)))
    const [ps, ts] = await Promise.all([
        ids('id_province').length ? Provinces.findAll({ where: { id: ids('id_province') }, raw: true } as any) : [],
        ids('id_territoire').length ? Territoires.findAll({ where: { id: ids('id_territoire') }, raw: true } as any) : [],
    ])
    return { P: parId(ps as any[]), T: parId(ts as any[]) }
}

/** Carte d'une annonce (liste). Le téléphone et le contour ne sont donnés que sur la page de détail. */
function carteAnnonce(a: any, L: { P: Map<number, any>, T: Map<number, any> }) {
    return {
        id: a.id, reference: a.reference, type: a.type, operation: a.operation, titre: a.titre,
        prix: Number(a.prix), devise: a.devise, negociable: Boolean(a.negociable),
        tarifs_location: lireListeJSON(a.tarifs_location).map((t) => ({ ...t, libelle: libelleDuree(a.type, t) })),
        province: L.P.get(Number(a.id_province))?.province || null, territoire: L.T.get(Number(a.id_territoire))?.territoire || null, adresse: a.adresse,
        superficie_ha: a.superficie_ha === null || a.superficie_ha === undefined ? null : Number(a.superficie_ha), superficie_mesuree: Boolean(a.superficie_mesuree),
        cultures: lireListeJSON(a.cultures).map((c) => ({ ...c, libelle: CULTURES_ANNONCE[c.id] || c.id })), culture_autre: a.culture_autre,
        categorie_materiel: a.categorie_materiel, libelle_categorie: a.categorie_materiel ? CATEGORIES_MATERIEL[a.categorie_materiel] : null,
        images: lireListeJSON(a.images), date_publication: a.date_publication,
    }
}
function detailAnnonce(a: any, L: any) {
    const nb = (v: any) => (v === null || v === undefined ? null : Number(v))
    return {
        ...carteAnnonce(a, L), description: a.description, phone_contact: a.phone_contact, whatsapp: Boolean(a.whatsapp),
        id_province: a.id_province, id_territoire: a.id_territoire, perimetre_m: nb(a.perimetre_m),
        gps_polygone: lireListeJSON(a.gps_polygone), gps_latitude: nb(a.gps_latitude), gps_longitude: nb(a.gps_longitude), details: lireObjetJSON(a.details),
    }
}
/** Vue de gestion (annonceur, administration) : statut réel, échéance, paiements. */
function vueGestion(a: any, L: any, paiements: any[]) {
    const attente = paiements.find((p) => p.statut === 'en_attente' && Date.now() - new Date(p.createdAt).getTime() < DUREE_ATTENTE_MS)
    const statut = statutEffectif(a, Boolean(attente))
    return {
        ...detailAnnonce(a, L), statut, libelle_statut: LIBELLES_STATUTS_ANNONCE[statut], motif_suspension: a.motif_suspension, conclue: Boolean(a.conclue),
        date_expiration: a.date_expiration, vues: a.vues, createdAt: a.createdAt, updatedAt: a.updatedAt, deja_payee: paiements.some((p) => p.statut === 'paye'),
        paiement_en_attente: attente ? { reference: attente.reference, createdAt: attente.createdAt } : null,
        paiements: paiements.map((p) => ({ id: p.id, reference: p.reference, mois: p.mois, prix: Number(p.prix), devise: p.devise, statut: p.statut, createdAt: p.createdAt, debut: p.debut, fin: p.fin })),
    }
}
async function vuesGestion(annonces: any[]) {
    if (!annonces.length) return []
    const [L, paiements] = await Promise.all([
        lieuxDe(annonces),
        PaiementsAnnonces.findAll({ where: { id_annonce: annonces.map((a) => a.id) }, order: [['id', 'DESC']], raw: true }),
    ])
    const groupes = new Map<number, any[]>()
    for (const p of paiements as any[]) groupes.set(p.id_annonce, [...(groupes.get(p.id_annonce) || []), p])
    return annonces.map((a) => vueGestion(a, L, groupes.get(a.id) || []))
}

/** Seules ces annonces sont publiques : payées, non échues, non conclues, annonceur actif. */
const enLigne = (): WhereOptions<any> => ({
    statut: 'publiee', conclue: false, date_expiration: { [Op.gt]: new Date() },
    [Op.and]: [literal("id_annonceur IN (SELECT id FROM __tbl_ecom_annonceurs WHERE statut = 'active')")],
})

/** Réserve la suite à un annonceur validé et actif ; le place dans req.annonceur. */
export async function accesAnnonceur(req: Request, res: Response, next: NextFunction) {
    try {
        const id = moi(req)
        if (!id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous à l'espace annonceur.")
        const a = (await Annonceurs.findOne({ where: { id_user: id } }))?.toJSON()
        if (!a) return Responder(res, HttpStatusCode.Forbidden, "Votre compte n'est pas encore annonceur.")
        if (a.statut !== 'active') return Responder(res, HttpStatusCode.Forbidden, 'Votre compte annonceur est suspendu : contactez HewAgri.')
        ;(req as any).annonceur = a
        return next()
    } catch (error) { return echec(res, error, 'Vérification de votre accès impossible.') }
}
const monAnnonce = (req: Request, options: any = {}) =>
    Annonces.findOne({ where: { id: entier(req.params.id) || 0, id_annonceur: (req as any).annonceur.id }, ...options })

const supprimerFichier = (chemin: string) => { fs.unlink(path.join(DOSSIER_IMAGES, path.basename(chemin)), () => { }) }

export const __controllerAnnonces = {
    /* ---------------------------- Visiteurs ---------------------------- */

    /** Listes de choix des formulaires et des filtres, et tarifs de visibilité ouverts. */
    references: async (_req: Request, res: Response) => {
        try {
            const tarifs = await TarifsVisibilite.findAll({ where: { actif: true }, order: [['mois', 'ASC']], raw: true })
            return Responder(res, HttpStatusCode.Ok, {
                types: TYPES_ANNONCE, operations: OPERATIONS, tris: TRIS, cultures: CULTURES_ANNONCE, categories_materiel: CATEGORIES_MATERIEL, etats_materiel: ETATS_MATERIEL,
                acces_eau: ACCES_EAU, acces_route: ACCES_ROUTE, types_sol: TYPES_SOL, titres_parcelle: TITRES_PARCELLE,
                unites_location: Object.fromEntries(Object.entries(UNITES_LOCATION).map(([t, u]) => [t, Object.fromEntries(Object.entries(u).map(([k, v]) => [k, [v[0], v[1]]]))])),
                max_images: MAX_IMAGES, tarifs_visibilite: (tarifs as any[]).map(tarifVue),
            })
        } catch (error) { return echec(res, error, 'Les informations du formulaire sont indisponibles. Réessayez.') }
    },

    publiques: async (req: Request, res: Response) => {
        const q = req.query as any
        const dans = (v: any, liste: Record<string, string>) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(liste, v) ? v : null)
        try {
            const where: any = enLigne()
            const type = dans(q.type, TYPES_ANNONCE), categorie = dans(q.categorie, CATEGORIES_MATERIEL), culture = dans(q.culture, CULTURES_ANNONCE)
            if (type) where.type = type
            if (entier(q.province)) where.id_province = entier(q.province)
            if (categorie) where.categorie_materiel = categorie
            // `culture` vient de la liste ci-dessus : aucune saisie libre n'entre dans la requête.
            if (culture) where[Op.and].push(literal(`JSON_CONTAINS(cultures, '{"id":"${culture}"}')`))
            const mots = texte(q.q, 80)
            if (mots) where[Op.or] = ['titre', 'description', 'adresse', 'culture_autre', 'reference'].map((c) => ({ [c]: { [Op.like]: `%${mots}%` } }))
            const operation = dans(q.operation, OPERATIONS)
            const page = entier(q.page) || 1
            const tri = dans(q.tri, TRIS) || 'recentes'
            const taux = Number(((await Configs.findOne({ order: [['id', 'DESC']] }))?.toJSON() as any)?.taux_change) || 2800
            // Les prix en CDF et en USD se comparent au taux du jour.
            const prixUsd = literal(`(CASE WHEN devise = 'CDF' THEN prix / ${taux} ELSE prix END)`)
            const ordres: Record<string, any> = {
                recentes: [['date_publication', 'DESC']], prix_asc: [[prixUsd, 'ASC']], prix_desc: [[prixUsd, 'DESC']],
                surface_desc: [['superficie_ha', 'DESC']], surface_asc: [[literal('superficie_ha IS NULL'), 'ASC'], ['superficie_ha', 'ASC']],
            }
            const compter = (op: string) => Annonces.count({ where: { ...where, operation: op } })
            const [rows, vente, location] = await Promise.all([
                Annonces.findAll({ where: operation ? { ...where, operation } : where, order: [...ordres[tri], ['id', 'DESC']], limit: PAR_PAGE, offset: (page - 1) * PAR_PAGE, raw: true } as any),
                compter('vente'), compter('location'),
            ])
            const L = await lieuxDe(rows as any[])
            const total = operation === 'vente' ? vente : operation === 'location' ? location : vente + location
            return Responder(res, HttpStatusCode.Ok, {
                rows: (rows as any[]).map((a) => carteAnnonce(a, L)), total, page, pages: Math.max(1, Math.ceil(total / PAR_PAGE)),
                compteurs: { toutes: vente + location, vente, location },
            })
        } catch (error) { return echec(res, error, 'Les annonces ne peuvent pas être chargées. Réessayez dans un instant.') }
    },

    publique: async (req: Request, res: Response) => {
        try {
            const a: any = await Annonces.findOne({ where: { id: entier(req.params.id) || 0, ...(enLigne() as any) }, raw: true } as any)
            if (!a) return Responder(res, HttpStatusCode.NotFound, "Cette annonce n'est plus en ligne.")
            Annonces.increment('vues', { by: 1, where: { id: a.id }, silent: true } as any).catch(() => { })
            const [L, annonceur] = await Promise.all([lieuxDe([a]), Annonceurs.findOne({ where: { id: a.id_annonceur }, attributes: ['nom', 'createdAt'], raw: true })])
            return Responder(res, HttpStatusCode.Ok, { ...detailAnnonce(a, L), annonceur: { nom: (annonceur as any)?.nom, depuis: (annonceur as any)?.createdAt } })
        } catch (error) { return echec(res, error, "L'annonce ne peut pas être chargée.") }
    },

    /**
     * Formulaire « Devenir annonceur ». Avec un compte connecté, la demande
     * porte sur le numéro de ce compte. Une demande en attente pour le même
     * numéro est mise à jour au lieu d'être dupliquée.
     */
    demande: async (req: Request, res: Response) => {
        try {
            const id = moi(req)
            const compte = id ? ((await Users.findOne({ where: { id }, attributes: ['id', 'phone'] }))?.toJSON() as any) : null
            const r = normaliserDemandeAnnonceur(compte?.phone ? { ...req.body, phone: compte.phone } : req.body)
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            const MERCI = "Votre demande est enregistrée. L'équipe HewAgri l'examine et vous prévient par SMS dès sa validation."
            if (r.robot) return Responder(res, HttpStatusCode.Created, MERCI)
            const phone = fillphone({ phone: r.demande!.phone })
            const existant = await Annonceurs.findOne({ where: { phone, statut: ['en_attente', 'active', 'inactive'] }, order: [['id', 'DESC']] })
            const statut = existant?.toJSON().statut
            if (statut === 'active' || statut === 'inactive') return Responder(res, HttpStatusCode.Conflict, "Ce numéro est déjà celui d'un annonceur. Connectez-vous à l'espace annonceur.")
            const valeurs = { ...r.demande, phone, ...(compte ? { demande_par: compte.id } : {}) }
            if (existant) {
                await existant.update(valeurs)
                return Responder(res, HttpStatusCode.Ok, "Votre demande en attente a été mise à jour. Vous serez prévenu par SMS dès sa validation.")
            }
            await Annonceurs.create({ ...valeurs, statut: 'en_attente' })
            return Responder(res, HttpStatusCode.Created, MERCI)
        } catch (error) { return echec(res, error, "La demande n'a pas pu être enregistrée. Réessayez dans un instant.") }
    },

    /* ---------------------------- Annonceur ---------------------------- */

    /** Compte annonceur de la personne connectée, ou sa demande en cours ; `null` si elle n'en a pas. */
    monCompte: async (req: Request, res: Response) => {
        const id = moi(req)
        if (!id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous à l'espace annonceur.")
        try {
            const telephone = (req as any).currentuser?.phone
            const a = (await Annonceurs.findOne({ where: { id_user: id } }))
                || (await Annonceurs.findOne({ where: { id_user: null, [Op.or]: [{ demande_par: id }, ...(telephone ? [{ phone: telephone }] : [])] } as any, order: [['id', 'DESC']] }))
            return Responder(res, HttpStatusCode.Ok, { compte: a ? annonceurVue(a.toJSON()) : null, telephone: telephone || null })
        } catch (error) { return echec(res, error, "Votre espace n'a pas pu être chargé.") }
    },

    mesAnnonces: async (req: Request, res: Response) => {
        try {
            const rows = await Annonces.findAll({ where: { id_annonceur: (req as any).annonceur.id }, order: [['id', 'DESC']], raw: true })
            return Responder(res, HttpStatusCode.Ok, { rows: await vuesGestion(rows as any[]) })
        } catch (error) { return echec(res, error, 'Vos annonces ne peuvent pas être chargées.') }
    },

    creer: async (req: Request, res: Response) => {
        const r = normaliserAnnonce(req.body)
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        try {
            const a = await Annonces.create({ ...r.champs, id_annonceur: (req as any).annonceur.id, images: [], statut: 'brouillon' })
            await a.update({ reference: referenceAnnonce(a.toJSON().id) })
            return Responder(res, HttpStatusCode.Created, (await vuesGestion([a.toJSON()]))[0])
        } catch (error) { return echec(res, error, "L'annonce n'a pas pu être enregistrée.") }
    },

    modifier: async (req: Request, res: Response) => {
        try {
            const a = await monAnnonce(req)
            if (!a) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            const { id, type, operation } = a.toJSON()
            const payee = await PaiementsAnnonces.count({ where: { id_annonce: id, statut: 'paye' } })
            const r = normaliserAnnonce(req.body, payee ? { type, operation } : undefined)
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            await a.update(r.champs!)
            return Responder(res, HttpStatusCode.Ok, (await vuesGestion([a.toJSON()]))[0])
        } catch (error) { return echec(res, error, "Les modifications n'ont pas pu être enregistrées.") }
    },

    supprimer: async (req: Request, res: Response) => {
        try {
            const a = await monAnnonce(req)
            if (!a) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            await a.destroy()
            return Responder(res, HttpStatusCode.Ok, 'Annonce supprimée.')
        } catch (error) { return echec(res, error, "L'annonce n'a pas pu être supprimée.") }
    },

    /** Vendue ou louée : l'annonce quitte la liste publique, et peut y revenir. */
    conclure: async (req: Request, res: Response) => {
        try {
            const a = await monAnnonce(req)
            if (!a) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            await a.update({ conclue: Boolean((req.body as any)?.conclue) })
            return Responder(res, HttpStatusCode.Ok, (await vuesGestion([a.toJSON()]))[0])
        } catch (error) { return echec(res, error, "L'annonce n'a pas pu être mise à jour.") }
    },

    /** Ajoute UNE photo (champ `image`), réduite et convertie : le contenu est relu, l'extension ne suffit pas. */
    ajouterImage: async (req: Request, res: Response) => {
        const fichier = (req as any).files?.image
        if (!fichier || Array.isArray(fichier)) return Responder(res, HttpStatusCode.NotAcceptable, 'Choisissez une photo.')
        let chemin: string | null = null
        try {
            if (!(await monAnnonce(req))) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            const nom = generateFilename({ prefix: 'annonce', tempname: 'photo.jpg' })
            try {
                await sharp(fichier.data).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toFile(path.join(DOSSIER_IMAGES, nom))
            } catch (error) {
                log(error)
                return Responder(res, HttpStatusCode.NotAcceptable, "Cette photo n'est pas lisible. Choisissez une image JPG, PNG ou WebP.")
            }
            chemin = `__assets/as_assets/${nom}`
            const images = await connect.transaction(async (transaction) => {
                const a = await monAnnonce(req, { transaction, lock: transaction.LOCK.UPDATE })
                const liste = lireListeJSON(a?.toJSON().images)
                if (!a || liste.length >= MAX_IMAGES) return null
                await a.update({ images: [...liste, chemin] }, { transaction })
                return [...liste, chemin]
            })
            if (!images) { supprimerFichier(chemin); return Responder(res, HttpStatusCode.NotAcceptable, `${MAX_IMAGES} photos au plus par annonce.`) }
            return Responder(res, HttpStatusCode.Created, { images })
        } catch (error) {
            if (chemin) supprimerFichier(chemin)
            return echec(res, error, "La photo n'a pas pu être ajoutée.")
        }
    },

    retirerImage: async (req: Request, res: Response) => {
        try {
            const r = await connect.transaction(async (transaction) => {
                const a = await monAnnonce(req, { transaction, lock: transaction.LOCK.UPDATE })
                if (!a) return { statut: HttpStatusCode.NotFound, message: 'Annonce introuvable.' }
                const liste = lireListeJSON(a.toJSON().images)
                const chemin = liste.find((x) => path.basename(x) === req.params.nom)
                if (!chemin) return { statut: HttpStatusCode.NotFound, message: 'Photo introuvable.' }
                if (liste.length === 1 && a.toJSON().statut === 'publiee') return { statut: HttpStatusCode.Conflict, message: "Une annonce publiée garde au moins une photo : ajoutez d'abord la nouvelle." }
                const images = liste.filter((x) => x !== chemin)
                await a.update({ images }, { transaction })
                return { images, chemin }
            })
            if (r.statut) return Responder(res, r.statut, r.message)
            supprimerFichier(r.chemin!)
            return Responder(res, HttpStatusCode.Ok, { images: r.images })
        } catch (error) { return echec(res, error, "La photo n'a pas pu être retirée.") }
    },

    /** Lance le paiement mobile d'une période. Le prix vient du tarif enregistré, jamais du navigateur. */
    payer: async (req: Request, res: Response) => {
        const { id_tarif, telephone } = (req.body || {}) as any
        const numero = analyserTelephoneMobileMoney(telephone)
        if (!numero.valide) return Responder(res, HttpStatusCode.NotAcceptable, numero.motif || 'Numéro mobile money invalide.')
        try {
            const annonce = (await monAnnonce(req))?.toJSON()
            if (!annonce) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            const raison = raisonNonPublicible({ statut: annonce.statut, images: lireListeJSON(annonce.images) })
            if (raison) return Responder(res, HttpStatusCode.NotAcceptable, raison)
            const tarif: any = await TarifsVisibilite.findOne({ where: { id: entier(id_tarif) || 0, actif: true }, raw: true })
            if (!tarif) return Responder(res, HttpStatusCode.NotAcceptable, "Choisissez une durée de visibilité proposée.")
            const recent = await PaiementsAnnonces.findOne({ where: { id_annonce: annonce.id, statut: 'en_attente', createdAt: { [Op.gt]: new Date(Date.now() - DELAI_RELANCE_MS) } } as any })
            if (recent) return Responder(res, HttpStatusCode.Conflict, "Une demande de paiement vient d'être envoyée : validez-la sur votre téléphone, ou attendez une minute avant d'en lancer une autre.")

            // Enregistré AVANT l'appel : si FlexPay confirme très vite, le paiement est déjà connu.
            const reference = `AN${randomLongNumber({ length: 13 })}`
            const prix = Number(tarif.prix)
            const paiement = await PaiementsAnnonces.create({ id_annonce: annonce.id, id_annonceur: annonce.id_annonceur, reference, mois: tarif.mois, prix, devise: tarif.devise, telephone: numero.normalise, statut: 'en_attente' })
            const lance = await Payements.pay({ phone: numero.normalise!, customer_phone: (req as any).annonceur.phone, amount: prix, currency: tarif.devise, createdby: moi(req)!, reference })
                .catch((error: any) => { log(error); return null })
            if (!lance || lance.code !== 200) {
                await paiement.update({ statut: 'echoue' })
                return Responder(res, HttpStatusCode.NotAcceptable, "Le paiement n'a pas pu être lancé. Vérifiez le numéro et réessayez dans un instant.")
            }
            return Responder(res, HttpStatusCode.Ok, { reference, mois: tarif.mois, prix, devise: tarif.devise, telephone: numero.normalise })
        } catch (error) { return echec(res, error, "Le paiement n'a pas pu être lancé.") }
    },

    /** Suivi du paiement (la page l'appelle toutes les quelques secondes) ; publie l'annonce dès qu'il est confirmé. */
    suivrePaiement: async (req: Request, res: Response) => {
        try {
            const a = await monAnnonce(req)
            const p = a && await PaiementsAnnonces.findOne({ where: { reference: String(req.params.reference), id_annonce: a.toJSON().id } })
            if (!p) return Responder(res, HttpStatusCode.NotFound, 'Paiement introuvable.')
            const { etat, nouveau } = await verifierPaiementAnnonce(p.toJSON())
            if (nouveau) notifierPublication(p.toJSON().reference)
            await a.reload()
            return Responder(res, HttpStatusCode.Ok, { etat, annonce: (await vuesGestion([a.toJSON()]))[0] })
        } catch (error) { return echec(res, error, "Le paiement n'a pas pu être vérifié. Il le sera de nouveau dans un instant.") }
    },

    /* -------------------------- Administration ------------------------- */

    adminAnnonceurs: async (_req: Request, res: Response) => {
        try {
            const [rows, nb] = await Promise.all([
                Annonceurs.findAll({ order: [['id', 'DESC']], raw: true }),
                Annonces.count({ group: ['id_annonceur'] } as any) as any,
            ])
            const N = new Map((nb as any[]).map((x) => [Number(x.id_annonceur), Number(x.count)]))
            return Responder(res, HttpStatusCode.Ok, { rows: (rows as any[]).map((a) => ({ ...annonceurVue(a), annonces: N.get(a.id) || 0 })) })
        } catch (error) { return echec(res, error, 'Les annonceurs ne peuvent pas être chargés.') }
    },

    /**
     * Valide une demande. Si le numéro a déjà un compte (client, membre…),
     * ce compte devient annonceur et garde son code PIN ; sinon un compte
     * est créé et son code PIN envoyé par SMS.
     */
    validerAnnonceur: async (req: Request, res: Response) => {
        try {
            const annonceur = await Annonceurs.findOne({ where: { id: entier(req.params.id) || 0 } })
            if (!annonceur) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable.')
            const d = annonceur.toJSON()
            if (d.statut !== 'en_attente') return Responder(res, HttpStatusCode.Conflict, 'Cette demande a déjà été traitée.')
            const phone = fillphone({ phone: d.phone })
            const existant = (await Users.findOne({ where: { phone }, attributes: ['id'] }))?.toJSON() as any

            let pin: string | null = null
            let idUser = existant?.id as number | undefined
            if (idUser) {
                const autre = await Annonceurs.findOne({ where: { id_user: idUser } })
                if (autre) return Responder(res, HttpStatusCode.Conflict, 'Ce numéro a déjà un compte annonceur.')
            } else {
                do { pin = genererCodeChiffres(4) } while (pinTropSimple(pin))
                const secret = await hashPWD({ plaintext: pin })
                // L'email est unique dans les comptes : déjà pris, il reste seulement dans la fiche annonceur.
                const emailPris = d.email ? await Users.findOne({ where: { email: d.email }, attributes: ['id'] }) : null
                const u = await Users.create({ uuid: uuidv4(), nom: d.nom, postnom: '---', phone, email: emailPris ? null : d.email, password: secret, pin_hash: secret, isvalidated: 1 } as any)
                idUser = (u.toJSON() as any).id
            }
            if (!(await Hasroles.findOne({ where: { TblEcomUserId: idUser, TblEcomRoleId: ROLE_ANNONCEUR } as any }))) {
                let resultat: any = null
                await Services.addRoleToUser({ inputs: { idroles: [ROLE_ANNONCEUR], iduser: idUser! }, transaction: undefined as any, cb: (_e: any, r: any) => { resultat = r } })
                if (resultat && resultat.code !== 200) log('Rôle annonceur non attribué', resultat)
            }
            await annonceur.update({ statut: 'active', motif_rejet: null, id_user: idUser, traite_par: moi(req), date_traitement: new Date() })
            Services.onSendSMS({ is_flash: false, to: phone, content: messageCompteAnnonceur({ nom: d.nom, identifiant: phone, pin }), nature: pin ? 'otp' : 'notification' } as any).catch((e: any) => log(e))
            return Responder(res, HttpStatusCode.Ok, pin ? `Compte annonceur créé : le code PIN est envoyé par SMS au ${phone}.` : `Le compte existant du ${phone} est maintenant annonceur ; un SMS l'en informe.`)
        } catch (error) { return echec(res, error, "La demande n'a pas pu être validée.") }
    },

    rejeterAnnonceur: async (req: Request, res: Response) => {
        const motif = texte((req.body as any)?.motif, 500)
        if (motif.length < 3) return Responder(res, HttpStatusCode.NotAcceptable, 'Indiquez le motif du rejet.')
        try {
            const annonceur = await Annonceurs.findOne({ where: { id: entier(req.params.id) || 0 } })
            if (!annonceur) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable.')
            const d = annonceur.toJSON()
            if (d.statut !== 'en_attente') return Responder(res, HttpStatusCode.Conflict, 'Cette demande a déjà été traitée.')
            await annonceur.update({ statut: 'rejetee', motif_rejet: motif, traite_par: moi(req), date_traitement: new Date() })
            Services.onSendSMS({ is_flash: false, to: d.phone, content: `Bonjour ${d.nom}, votre demande de compte annonceur HewAgri n'a pas été acceptée. Motif : ${motif}. Vous pouvez envoyer une nouvelle demande sur kivugreen.cd/espace-annonceur.`, nature: 'notification' } as any).catch((e: any) => log(e))
            return Responder(res, HttpStatusCode.Ok, 'Demande rejetée.')
        } catch (error) { return echec(res, error, "La demande n'a pas pu être rejetée.") }
    },

    /** Suspend ou réactive un annonceur ; suspendu, toutes ses annonces sont masquées. */
    basculerAnnonceur: async (req: Request, res: Response) => {
        try {
            const annonceur = await Annonceurs.findOne({ where: { id: entier(req.params.id) || 0 } })
            const statut = annonceur?.toJSON().statut
            if (!annonceur) return Responder(res, HttpStatusCode.NotFound, 'Annonceur introuvable.')
            if (statut !== 'active' && statut !== 'inactive') return Responder(res, HttpStatusCode.Conflict, "Validez d'abord la demande.")
            await annonceur.update({ statut: statut === 'active' ? 'inactive' : 'active' })
            return Responder(res, HttpStatusCode.Ok, statut === 'active' ? 'Annonceur suspendu : ses annonces sont masquées.' : 'Annonceur réactivé.')
        } catch (error) { return echec(res, error, "L'annonceur n'a pas pu être mis à jour.") }
    },

    adminAnnonces: async (_req: Request, res: Response) => {
        try {
            const [rows, annonceurs] = await Promise.all([Annonces.findAll({ order: [['id', 'DESC']], raw: true }), Annonceurs.findAll({ attributes: ['id', 'nom', 'phone', 'statut'], raw: true })])
            const A = parId(annonceurs as any[])
            const annonceurDe = new Map((rows as any[]).map((r) => [r.id, A.get(r.id_annonceur) || null]))
            return Responder(res, HttpStatusCode.Ok, { rows: (await vuesGestion(rows as any[])).map((v) => ({ ...v, annonceur: annonceurDe.get(v.id) })) })
        } catch (error) { return echec(res, error, 'Les annonces ne peuvent pas être chargées.') }
    },

    /** Modération : masque une annonce (motif visible par l'annonceur) ou la rétablit. */
    modererAnnonce: async (req: Request, res: Response) => {
        const suspendre = Boolean((req.body as any)?.suspendre)
        const motif = texte((req.body as any)?.motif, 500)
        if (suspendre && motif.length < 3) return Responder(res, HttpStatusCode.NotAcceptable, 'Indiquez le motif : il est montré à la personne qui a publié.')
        try {
            const annonce = await Annonces.findOne({ where: { id: entier(req.params.id) || 0 } })
            if (!annonce) return Responder(res, HttpStatusCode.NotFound, 'Annonce introuvable.')
            const a = annonce.toJSON()
            if (suspendre) await annonce.update({ statut: 'suspendue', motif_suspension: motif })
            // Rétablie dans l'état que lui donnent ses paiements : jamais publiée sans avoir payé.
            else if (a.statut === 'suspendue') await annonce.update({ statut: a.date_expiration ? 'publiee' : 'brouillon', motif_suspension: null })
            return Responder(res, HttpStatusCode.Ok, suspendre ? 'Annonce suspendue.' : 'Annonce rétablie.')
        } catch (error) { return echec(res, error, "L'annonce n'a pas pu être mise à jour.") }
    },

    adminTarifs: async (_req: Request, res: Response) => {
        try {
            const rows = await TarifsVisibilite.findAll({ order: [['mois', 'ASC']], raw: true })
            return Responder(res, HttpStatusCode.Ok, { rows: (rows as any[]).map(tarifVue) })
        } catch (error) { return echec(res, error, 'Les tarifs ne peuvent pas être chargés.') }
    },

    /** Crée (POST) ou modifie (PUT /:id) une durée et son prix. */
    enregistrerTarif: async (req: Request, res: Response) => {
        const r = normaliserTarifVisibilite(req.body)
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        try {
            const id = req.params.id ? entier(req.params.id) || 0 : null
            const tarif = id === null ? null : await TarifsVisibilite.findOne({ where: { id } })
            if (id !== null && !tarif) return Responder(res, HttpStatusCode.NotFound, 'Tarif introuvable.')
            const doublon: any = await TarifsVisibilite.findOne({ where: { mois: r.champs!.mois }, raw: true })
            if (doublon && doublon.id !== id) return Responder(res, HttpStatusCode.Conflict, `La durée de ${r.champs!.mois} mois existe déjà.`)
            const t = tarif ? await tarif.update(r.champs!) : await TarifsVisibilite.create(r.champs!)
            return Responder(res, HttpStatusCode.Ok, tarifVue(t.toJSON()))
        } catch (error) { return echec(res, error, "Le tarif n'a pas pu être enregistré.") }
    },

    /** Les paiements gardent leur propre durée et leur prix : supprimer un tarif ne les change pas. */
    supprimerTarif: async (req: Request, res: Response) => {
        try {
            const n = await TarifsVisibilite.destroy({ where: { id: entier(req.params.id) || 0 } })
            return n ? Responder(res, HttpStatusCode.Ok, 'Tarif supprimé.') : Responder(res, HttpStatusCode.NotFound, 'Tarif introuvable.')
        } catch (error) { return echec(res, error, "Le tarif n'a pas pu être supprimé.") }
    },
}
