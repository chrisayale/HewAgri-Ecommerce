/**
 * Semences et produits phytosanitaires.
 *  - administration : catégories, produits et fiches techniques, ce qui est
 *    proposé à la vente, semenciers, commandes et versements ;
 *  - semencier validé : ses offres (prix, lot, stock) sur ces produits, ses commandes ;
 *  - visiteurs : catalogue, fiche, commande et paiement mobile, avec ou sans compte.
 * Règles : helper.intrants.ts. Paiement et stock : service.intrants.ts.
 */
import { NextFunction, Request, Response } from 'express'
import { Op } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import { log } from 'console'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { connect } from '../__databases/connecte'
import { HttpStatusCode as H } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { fillphone } from '../__helpers/helper.fillphone'
import { hashPWD } from '../__helpers/helper.passwords'
import { generateFilename, randomLongNumber } from '../__helpers/helper.random'
import { genererCodeChiffres, pinTropSimple } from '../__helpers/helper.verroupin'
import { analyserTelephoneMobileMoney } from '../__helpers/helper.checkout'
import { Services } from '../__services/serives.all'
import { Payements } from '../__services/services.payements'
import { Scheduler } from '../__services/services.scheduler'
import { envoyerSms, mouvementStock, notifierPaiementIntrant, verifierPaiementIntrant } from '../__services/service.intrants'
import { Users } from '../__models/model.users'
import { Hasroles } from '../__models/model.hasroles'
import { Configs } from '../__models/model.configs'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { CategoriesIntrants, CommandesIntrants, Intrants, LignesIntrants, OffresIntrants, PaiementsIntrants, Semenciers } from '../__models/model.intrants'
import {
    ALTITUDES, CLASSES_SEMENCE, CLASSES_TOXICITE, FAMILLES, LIBELLES_COMMANDE, LIGNES_PHYTO_OBLIGATOIRES, MAX_IMAGES, MINIMUM, MODELES_FICHE, PROVINCES_CULTURE, STRUCTURES, SUITE_COMMANDE, UNITES,
    airesDe, calculerMontants, libelleConditionnement, lireListe, messageCompte, normaliserCommande, normaliserDemande, normaliserIntrant, normaliserOffre, offreDisponible,
    raisonNonVendable, slugifier,
} from '../__helpers/helper.intrants'

export const ROLE_SEMENCIER = 11
const DOSSIER_IMAGES = 'src/__assets/as_assets'
const PAR_PAGE = 24
/** Délai pendant lequel on ne relance pas une demande de paiement déjà envoyée au téléphone. */
const DELAI_RELANCE_MS = 90 * 1000

const moi = (req: Request) => Number((req as any).currentuser?.__id) || null
const semencier = (req: Request) => (req as any).semencier
const entier = (v: any) => { const x = Number(v); return Number.isInteger(x) && x > 0 ? x : null }
const texte = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const parId = (rows: any[]) => new Map<number, any>(rows.map((r) => [Number(r.id), r]))
const nb = (v: any) => (v === null || v === undefined ? null : Number(v))
const plat = (v: any) => slugifier(String(v ?? '')).replace(/-/g, ' ')

/** Erreur dont le message est destiné à la personne. */
class Refus extends Error { constructor(public code: number, message: string) { super(message) } }
type Action = (req: Request, res: Response) => Promise<any>
/** Enveloppe une action : le résultat est renvoyé, un Refus garde son message, le reste est journalisé. */
const action = (defaut: string, f: Action) => async (req: Request, res: Response) => {
    try {
        const r = await f(req, res)
        return res.headersSent ? undefined : Responder(res, H.Ok, r)
    } catch (error) {
        if (error instanceof Refus) return Responder(res, error.code, error.message)
        log(error)
        return Responder(res, H.InternalServerError, defaut)
    }
}
const trouver = async (modele: any, where: any, message: string, options: any = {}) => {
    const x = await modele.findOne({ where, ...options })
    if (!x) throw new Refus(H.NotFound, message)
    return x
}
const valider = <T extends { erreur?: string }>(r: T): T => { if (r.erreur) throw new Refus(H.NotAcceptable, r.erreur); return r }

/* --------------------------------- Vues --------------------------------- */

const categorieVue = (c: any) => ({ id: c.id, famille: c.famille, nom: c.nom, slug: c.slug, description: c.description, ordre: c.ordre, actif: Boolean(c.actif) })
const produitVue = (p: any, C: Map<number, any>) => ({
    id: p.id, famille: p.famille, id_categorie: p.id_categorie, categorie: C.get(p.id_categorie)?.nom || null, nom: p.nom, code: p.code, slug: p.slug,
    type_variete: p.type_variete, resume: p.resume, images: lireListe(p.images), matiere_active: p.matiere_active, classe_toxicite: p.classe_toxicite, en_vente: Boolean(p.en_vente),
    aires: airesDe(p.fiche),
})
const produitDetail = (p: any, C: Map<number, any>) => ({
    ...produitVue(p, C), fiche: lireListe(p.fiche), source: p.source, numero_homologation: p.numero_homologation, homologation_expire_le: p.homologation_expire_le,
})
const offreVue = (o: any) => ({
    id: o.id, id_intrant: o.id_intrant, contenance: Number(o.contenance), unite: o.unite, conditionnement: libelleConditionnement(o), prix: Number(o.prix), devise: o.devise, stock: o.stock,
    classe_semence: o.classe_semence, libelle_classe: o.classe_semence ? CLASSES_SEMENCE[o.classe_semence] : null, taux_germination: nb(o.taux_germination), numero_certificat: o.numero_certificat,
    numero_lot: o.numero_lot, date_production: o.date_production, date_expiration: o.date_expiration,
})
const offreGestion = (o: any) => ({ ...offreVue(o), en_ligne: Boolean(o.en_ligne), suspendue: Boolean(o.suspendue), motif_suspension: o.motif_suspension, disponible: offreDisponible(o) })
const semencierVue = (s: any, L: any) => ({
    id: s.id, nom: s.nom, structure: s.structure, libelle_structure: STRUCTURES[s.structure] || s.structure, contact_nom: s.contact_nom, phone: s.phone, email: s.email,
    id_province: s.id_province, id_territoire: s.id_territoire, province: L.P.get(s.id_province)?.province || null, territoire: L.T.get(s.id_territoire)?.territoire || null, adresse: s.adresse,
    presentation: s.presentation, numero_agrement: s.numero_agrement, vend_semences: Boolean(s.vend_semences), vend_phyto: Boolean(s.vend_phyto), taux_commission: Number(s.taux_commission),
    statut: s.statut, motif_rejet: s.motif_rejet, createdAt: s.createdAt,
})
const vendeurPublic = (s: any, L: any) => { const v = semencierVue(s, L); return { id: v.id, nom: v.nom, libelle_structure: v.libelle_structure, province: v.province, territoire: v.territoire, adresse: v.adresse, presentation: v.presentation } }

async function lieuxDe(rows: any[]) {
    const ids = (k: string) => Array.from(new Set(rows.map((r) => r[k]).filter(Boolean)))
    const [p, t] = await Promise.all([
        ids('id_province').length ? Provinces.findAll({ where: { id: ids('id_province') }, raw: true } as any) : [],
        ids('id_territoire').length ? Territoires.findAll({ where: { id: ids('id_territoire') }, raw: true } as any) : [],
    ])
    return { P: parId(p as any[]), T: parId(t as any[]) }
}
const categories = async () => parId(await CategoriesIntrants.findAll({ raw: true }) as any[])
const vendFamille = (s: any, famille: string) => Boolean(famille === 'phyto' ? s?.vend_phyto : s?.vend_semences)

/** Produits en vente, avec leurs offres réellement disponibles et les semenciers actifs. */
async function marche(where: any = {}) {
    const [produits, C, actifs] = await Promise.all([
        Intrants.findAll({ where: { ...where, en_vente: true }, raw: true }) as Promise<any[]>, categories(),
        Semenciers.findAll({ where: { statut: 'active' }, raw: true }) as Promise<any[]>,
    ])
    // Une homologation expirée retire le produit sans attendre l'administration.
    const visibles = produits.filter((p) => C.get(p.id_categorie)?.actif && !raisonNonVendable(p))
    const S = parId(actifs), P = parId(visibles)
    const offres = visibles.length && actifs.length
        ? (await OffresIntrants.findAll({ where: { id_intrant: visibles.map((p) => p.id), id_semencier: actifs.map((s) => s.id), en_ligne: true, suspendue: false, stock: { [Op.gt]: 0 } } as any, raw: true }) as any[])
            .filter((o) => offreDisponible(o) && vendFamille(S.get(o.id_semencier), P.get(o.id_intrant).famille))
        : []
    return { produits: visibles, C, S, offres }
}

/** Catalogue en vente, pour le site et l'assistant WhatsApp : les produits disponibles d'abord ; les compteurs suivent la recherche, pas la catégorie. */
export async function catalogue(q: any) {
    const { produits, C, S, offres } = await marche(FAMILLES[q.famille] ? { famille: q.famille } : {})
    const taux = Number(((await Configs.findOne({ order: [['id', 'DESC']] }))?.toJSON() as any)?.taux_change) || 2800
    const usd = (o: any) => Number(o.prix) / (o.devise === 'CDF' ? taux : 1)
    const parProduit = new Map<number, any[]>()
    const province = entier(q.province)
    for (const o of offres) if (!province || S.get(o.id_semencier).id_province === province) parProduit.set(o.id_intrant, [...(parProduit.get(o.id_intrant) || []), o])
    const mots = plat(texte(q.q, 80)).split(' ').filter(Boolean)
    let rows = produits.map((p) => {
        const siennes = (parProduit.get(p.id) || []).sort((a, b) => usd(a) - usd(b)), m = siennes[0]
        return { ...produitVue(p, C), offres: siennes.length, vendeurs: new Set(siennes.map((o) => o.id_semencier)).size, a_partir_de: m ? { prix: Number(m.prix), devise: m.devise, conditionnement: libelleConditionnement(m) } : null, fiche: p.fiche }
    }).filter((p) => (!mots.length || mots.every((x) => plat([p.nom, p.code, p.categorie, p.type_variete, p.resume, p.matiere_active, typeof p.fiche === 'string' ? p.fiche : JSON.stringify(p.fiche)].join(' ')).includes(x)))
        && (!q.aire || p.aires.provinces.includes(String(q.aire))) && (!q.altitude || p.aires.altitudes.includes(String(q.altitude)))
        && (!(province || q.dispo === '1') || p.offres > 0))
    const compteurs: Record<number, number> = {}
    rows.forEach((p) => { compteurs[p.id_categorie] = (compteurs[p.id_categorie] || 0) + 1 })
    const toutes = rows.length
    if (entier(q.categorie)) rows = rows.filter((p) => p.id_categorie === entier(q.categorie))
    rows.sort((a, b) => Number(b.offres > 0) - Number(a.offres > 0) || (C.get(a.id_categorie)?.ordre ?? 0) - (C.get(b.id_categorie)?.ordre ?? 0) || a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
    const actives = Array.from(C.values()).filter((c) => c.actif).sort((a, b) => a.ordre - b.ordre).map((c) => ({ id: c.id as number, nom: c.nom as string, famille: c.famille as string }))
    return { rows: rows.map(({ fiche, ...p }) => p), total: rows.length, toutes, compteurs, categories: actives }
}
/** Toutes les variétés d'une culture, même hors vente (conseils de la météo) ; les offres seulement si elles se vendent. */
export async function varietesDe(categorie: string) {
    const c: any = await CategoriesIntrants.findOne({ where: { slug: categorie, famille: 'semence', actif: true }, raw: true })
    if (!c) return []
    const [produits, m] = await Promise.all([Intrants.findAll({ where: { id_categorie: c.id }, raw: true }) as Promise<any[]>, marche({ id_categorie: c.id })])
    return produits.map((p) => {
        const siennes = m.offres.filter((o) => o.id_intrant === p.id).sort((a, b) => Number(a.contenance) - Number(b.contenance)), o = siennes[0]
        return {
            nom: p.nom, slug: p.slug, code: p.code, resume: p.resume, images: lireListe(p.images), en_vente: m.produits.some((x) => x.id === p.id), fiche: p.fiche, offres: siennes.length,
            a_partir_de: o ? { prix: Number(o.prix), devise: o.devise, conditionnement: libelleConditionnement(o) } : null,
        }
    })
}
export async function produitPublic(slug: string) {
    const { produits, C, S, offres } = await marche({ slug })
    if (!produits.length) return null
    const L = await lieuxDe(offres.map((o) => S.get(o.id_semencier)))
    return { ...produitDetail(produits[0], C), offres: offres.sort((a, b) => Number(a.contenance) - Number(b.contenance)).map((o) => ({ ...offreVue(o), semencier: vendeurPublic(S.get(o.id_semencier), L) })) }
}

async function vuesCommandes(rows: any[]) {
    if (!rows.length) return []
    const ids = rows.map((c) => c.id)
    const [lignes, paiements, S] = await Promise.all([
        LignesIntrants.findAll({ where: { id_commande: ids }, raw: true }) as Promise<any[]>, PaiementsIntrants.findAll({ where: { id_commande: ids }, order: [['id', 'DESC']], raw: true }) as Promise<any[]>,
        Semenciers.findAll({ where: { id: rows.map((c) => c.id_semencier) }, raw: true }) as Promise<any[]>,
    ])
    const vendeurs = parId(S), L = await lieuxDe(S)
    return rows.map((c) => {
        const siens = paiements.filter((p) => p.id_commande === c.id), s = vendeurs.get(c.id_semencier)
        const recu = siens.filter((p) => p.statut === 'paye').reduce((t, p) => t + Number(p.montant), 0)
        return {
            id: c.id, reference: c.reference, statut: c.statut, libelle_statut: LIBELLES_COMMANDE[c.statut], acheteur_nom: c.acheteur_nom, acheteur_phone: c.acheteur_phone, remise: c.remise, adresse: c.adresse,
            total: Number(c.total), devise: c.devise, taux_commission: Number(c.taux_commission), commission: Number(c.commission), net: Number(c.total) - Number(c.commission),
            stock_insuffisant: Boolean(c.stock_insuffisant), motif_annulation: c.motif_annulation, createdAt: c.createdAt, date_paiement: c.date_paiement, date_livraison: c.date_livraison,
            verse_le: c.verse_le, versement_reference: c.versement_reference, suites: SUITE_COMMANDE[c.statut] || [],
            a_rembourser: Math.max(0, recu - (c.statut === 'annulee' ? 0 : Number(c.total))), paiement: siens[0]?.statut || null,
            lignes: lignes.filter((l) => l.id_commande === c.id).map((l) => ({ id: l.id, id_offre: l.id_offre, nom: l.nom, famille: l.famille, conditionnement: l.conditionnement, numero_lot: l.numero_lot, qte: l.qte, prix_unitaire: Number(l.prix_unitaire), total: Number(l.total) })),
            semencier: s ? { ...vendeurPublic(s, L), phone: s.phone } : null,
        }
    })
}
/** Suivi par référence : le numéro de l'acheteur est masqué, la commission n'y figure pas. */
const commandePublique = async (c: any) => {
    const { taux_commission, commission, net, verse_le, versement_reference, stock_insuffisant, suites, a_rembourser, acheteur_phone, ...v } = (await vuesCommandes([c]))[0]
    return { ...v, acheteur_phone: `${acheteur_phone.slice(0, 4)}••••${acheteur_phone.slice(-2)}` }
}

/** Commandes passées avec ce numéro (assistant WhatsApp) : la référence d'une autre personne ne donne rien. */
export async function commandesDuNumero(numeros: string[], reference?: string) {
    if (!numeros.length) return []
    return vuesCommandes(await CommandesIntrants.findAll({ where: { acheteur_phone: numeros, ...(reference ? { reference } : {}) }, order: [['id', 'DESC']], limit: 3, raw: true }) as any[])
}

/** Réserve la suite à un semencier validé et actif ; le place dans req.semencier. */
export async function accesSemencier(req: Request, res: Response, next: NextFunction) {
    try {
        const id = moi(req)
        if (!id) return Responder(res, H.Unauthorized, "Connectez-vous à l'espace semencier.")
        const s: any = await Semenciers.findOne({ where: { id_user: id }, raw: true })
        if (!s) return Responder(res, H.Forbidden, "Votre compte n'est pas encore semencier.")
        if (s.statut !== 'active') return Responder(res, H.Forbidden, 'Votre compte semencier est suspendu : contactez HewAgri.')
        ;(req as any).semencier = s
        return next()
    } catch (error) { log(error); return Responder(res, H.InternalServerError, 'Vérification de votre accès impossible.') }
}
const supprimerFichier = (chemin: string) => { fs.unlink(path.join(DOSSIER_IMAGES, path.basename(chemin)), () => { }) }

async function slugLibre(modele: any, base: string, sauf?: number): Promise<string> {
    for (let i = 1; ; i++) {
        const slug = i === 1 ? base : `${base}-${i}`
        const x: any = await modele.findOne({ where: { slug }, raw: true, paranoid: false })
        if (!x || x.id === sauf) return slug
    }
}

export const __controllerIntrants = {
    /* ------------------------------ Visiteurs ------------------------------ */

    references: action('Les informations du formulaire sont indisponibles. Réessayez.', async () => ({
        familles: FAMILLES, structures: STRUCTURES, classes_semence: CLASSES_SEMENCE, classes_toxicite: CLASSES_TOXICITE, unites: UNITES, modeles_fiche: MODELES_FICHE,
        lignes_phyto_obligatoires: LIGNES_PHYTO_OBLIGATOIRES, statuts_commande: LIBELLES_COMMANDE, max_images: MAX_IMAGES, provinces_culture: PROVINCES_CULTURE, altitudes: ALTITUDES,
        categories: (await CategoriesIntrants.findAll({ where: { actif: true }, order: [['ordre', 'ASC'], ['nom', 'ASC']], raw: true }) as any[]).map(categorieVue),
    })),

    publics: action('Le catalogue ne peut pas être chargé. Réessayez dans un instant.', async (req) => {
        const { categories: _, rows, ...r } = await catalogue(req.query as any), page = entier(req.query.page) || 1
        return { ...r, rows: rows.slice((page - 1) * PAR_PAGE, page * PAR_PAGE), page, pages: Math.max(1, Math.ceil(rows.length / PAR_PAGE)) }
    }),

    public: action('Cette fiche ne peut pas être chargée. Réessayez dans un instant.', async (req) => {
        const p = await produitPublic(String(req.params.slug))
        if (!p) throw new Refus(H.NotFound, "Ce produit n'est plus proposé.")
        return p
    }),

    /** Offres du panier : prix et stocks à jour ; celles qui ne se vendent plus sont absentes. */
    panier: action('Le panier ne peut pas être vérifié. Réessayez.', async (req) => {
        const ids = String(req.query.offres || '').split(',').map(entier).filter(Boolean).slice(0, 60)
        const { produits, C, S, offres } = await marche()
        const P = parId(produits), voulues = offres.filter((o) => ids.includes(o.id)), L = await lieuxDe(voulues.map((o) => S.get(o.id_semencier)))
        return voulues.map((o) => ({ ...offreVue(o), produit: produitVue(P.get(o.id_intrant), C), semencier: vendeurPublic(S.get(o.id_semencier), L) }))
    }),

    demande: action("La demande n'a pas pu être enregistrée. Réessayez dans un instant.", async (req, res) => {
        const id = moi(req)
        const compte = id ? ((await Users.findOne({ where: { id }, attributes: ['id', 'phone'] }))?.toJSON() as any) : null
        const r = valider(normaliserDemande(compte?.phone ? { ...req.body, phone: compte.phone } : req.body))
        const MERCI = "Votre demande est enregistrée. HewAgri vérifie votre agrément et vous prévient par SMS dès la validation."
        if (r.robot) return Responder(res, H.Created, MERCI)
        const phone = fillphone({ phone: r.champs!.phone })
        const existant = await Semenciers.findOne({ where: { phone, statut: ['en_attente', 'active', 'inactive'] }, order: [['id', 'DESC']] })
        const statut = existant?.toJSON().statut
        if (statut === 'active' || statut === 'inactive') throw new Refus(H.Conflict, "Ce numéro est déjà celui d'un semencier. Connectez-vous à l'espace semencier.")
        const valeurs = { ...r.champs, phone, ...(compte ? { demande_par: compte.id } : {}) }
        if (existant) { await existant.update(valeurs); return 'Votre demande en attente a été mise à jour. Vous serez prévenu par SMS dès sa validation.' }
        await Semenciers.create({ ...valeurs, statut: 'en_attente' })
        return Responder(res, H.Created, MERCI)
    }),

    /** Une commande = un seul semencier et une seule devise. Le stock ne sort qu'au paiement. */
    commander: action("La commande n'a pas pu être enregistrée. Réessayez dans un instant.", async (req, res) => {
        const r = valider(normaliserCommande(req.body))
        const { produits, S, offres } = await marche()
        const P = parId(produits), O = parId(offres)
        const lignes = r.lignes!.map((l) => ({ qte: l.qte, o: O.get(l.id_offre) }))
        if (lignes.some((l) => !l.o)) throw new Refus(H.Conflict, "Un produit de votre panier n'est plus disponible. Le panier a été actualisé.")
        const { id_semencier, devise } = lignes[0].o
        if (lignes.some((l) => l.o.id_semencier !== id_semencier || l.o.devise !== devise)) throw new Refus(H.NotAcceptable, 'Passez une commande par vendeur et par devise.')
        const rupture = lignes.find((l) => l.qte > l.o.stock)
        if (rupture) throw new Refus(H.Conflict, `Il ne reste que ${rupture.o.stock} emballage(s) de ${P.get(rupture.o.id_intrant).nom} (${libelleConditionnement(rupture.o)}).`)
        if (lignes.some((l) => P.get(l.o.id_intrant).famille === 'phyto') && !r.phyto_accepte) throw new Refus(H.NotAcceptable, "Confirmez que vous êtes majeur et que vous respecterez l'étiquette des produits phytosanitaires.")
        const vendeur = S.get(id_semencier)
        const { total, commission } = calculerMontants(lignes.map((l) => ({ prix: l.o.prix, qte: l.qte })), devise, vendeur.taux_commission)
        if (total < MINIMUM[devise]) throw new Refus(H.NotAcceptable, `Le montant minimum d'une commande est de ${MINIMUM[devise]} ${devise}.`)
        const reference = `SE${randomLongNumber({ length: 13 })}`
        await connect.transaction(async (transaction) => {
            const c = await CommandesIntrants.create({ ...r.champs, acheteur_phone: fillphone({ phone: r.champs!.acheteur_phone }), reference, id_semencier, id_user: moi(req), total, devise, taux_commission: vendeur.taux_commission, commission, statut: 'a_payer' }, { transaction })
            await LignesIntrants.bulkCreate(lignes.map(({ o, qte }) => {
                const p = P.get(o.id_intrant), u = Number(o.prix)
                return { id_commande: c.toJSON().id, id_offre: o.id, id_intrant: p.id, nom: p.nom, famille: p.famille, conditionnement: libelleConditionnement(o), numero_lot: o.numero_lot, qte, prix_unitaire: u, total: calculerMontants([{ prix: u, qte }], devise, 0).total }
            }), { transaction })
        })
        return Responder(res, H.Created, { reference, total, devise })
    }),

    payer: action("Le paiement n'a pas pu être lancé.", async (req) => {
        const numero = analyserTelephoneMobileMoney((req.body as any)?.telephone)
        if (!numero.valide) throw new Refus(H.NotAcceptable, numero.motif || 'Numéro mobile money invalide.')
        const c = (await trouver(CommandesIntrants, { reference: String(req.params.reference) }, 'Commande introuvable.')).toJSON()
        if (c.statut !== 'a_payer') throw new Refus(H.Conflict, c.statut === 'annulee' ? 'Cette commande est annulée.' : 'Cette commande est déjà payée.')
        const lignes: any[] = await LignesIntrants.findAll({ where: { id_commande: c.id }, raw: true })
        const O = parId((await marche()).offres)
        if (lignes.some((l) => !O.get(l.id_offre) || O.get(l.id_offre).stock < l.qte)) throw new Refus(H.Conflict, "Un produit de cette commande n'est plus en stock. Passez une nouvelle commande.")
        if (await PaiementsIntrants.findOne({ where: { id_commande: c.id, statut: 'en_attente', createdAt: { [Op.gt]: new Date(Date.now() - DELAI_RELANCE_MS) } } as any })) throw new Refus(H.Conflict, "Une demande vient d'être envoyée : validez-la sur votre téléphone, ou attendez une minute avant d'en lancer une autre.")
        // Enregistré AVANT l'appel : si FlexPay confirme très vite, le paiement est déjà connu.
        const reference = `SP${randomLongNumber({ length: 13 })}`
        const paiement = await PaiementsIntrants.create({ id_commande: c.id, reference, montant: c.total, devise: c.devise, telephone: numero.normalise, statut: 'en_attente' })
        const lance = await Payements.pay({ phone: numero.normalise!, customer_phone: c.acheteur_phone, amount: Number(c.total), currency: c.devise, createdby: moi(req) || 0, reference }).catch((e: any) => { log(e); return null })
        if (!lance || lance.code !== 200) {
            await paiement.update({ statut: 'echoue' })
            throw new Refus(H.NotAcceptable, "Le paiement n'a pas pu être lancé. Vérifiez le numéro et réessayez dans un instant.")
        }
        // Page fermée et webhook perdu : le paiement est tout de même relu plus tard.
        Scheduler.checkPayement({ munites: 1, secondes: 45 })
        return { reference: c.reference }
    }),

    /** Suivi public par référence ; relit chez FlexPay les demandes encore en attente. */
    suivre: action("La commande n'a pas pu être chargée.", async (req) => {
        const c = await trouver(CommandesIntrants, { reference: String(req.params.reference) }, 'Commande introuvable. Vérifiez la référence.')
        if (c.toJSON().statut === 'a_payer') {
            const attente: any[] = await PaiementsIntrants.findAll({ where: { id_commande: c.toJSON().id, statut: 'en_attente' }, raw: true })
            for (const p of attente) {
                const { nouveau } = await verifierPaiementIntrant(p).catch((e) => { log(e); return { nouveau: false } })
                if (nouveau) notifierPaiementIntrant(p.reference)
            }
            if (attente.length) await c.reload()
        }
        return commandePublique(c.toJSON())
    }),

    /* ------------------------------ Semencier ------------------------------ */

    monCompte: action("Votre espace n'a pas pu être chargé.", async (req) => {
        const id = moi(req)
        if (!id) throw new Refus(H.Unauthorized, "Connectez-vous à l'espace semencier.")
        const telephone = (req as any).currentuser?.phone
        const s: any = (await Semenciers.findOne({ where: { id_user: id }, raw: true }))
            || (await Semenciers.findOne({ where: { id_user: null, [Op.or]: [{ demande_par: id }, ...(telephone ? [{ phone: telephone }] : [])] } as any, order: [['id', 'DESC']], raw: true }))
        return { compte: s ? semencierVue(s, await lieuxDe([s])) : null, telephone: telephone || null }
    }),

    /** Produits que ce semencier a le droit de vendre. */
    monCatalogue: action('Le catalogue ne peut pas être chargé.', async (req) => {
        const { produits, C } = await marche()
        return produits.filter((p) => vendFamille(semencier(req), p.famille)).map((p) => produitVue(p, C)).sort((a, b) => String(a.categorie).localeCompare(String(b.categorie), 'fr') || a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
    }),

    mesOffres: action('Vos offres ne peuvent pas être chargées.', async (req) => {
        const rows: any[] = await OffresIntrants.findAll({ where: { id_semencier: semencier(req).id }, order: [['id', 'DESC']], raw: true })
        const [P, C] = await Promise.all([Intrants.findAll({ where: { id: rows.map((o) => o.id_intrant) }, paranoid: false, raw: true }) as Promise<any[]>, categories()])
        const Pm = parId(P)
        return rows.map((o) => ({ ...offreGestion(o), produit: { ...produitVue(Pm.get(o.id_intrant), C), en_vente: Boolean(Pm.get(o.id_intrant).en_vente) && !raisonNonVendable(Pm.get(o.id_intrant)) } }))
    }),

    /** Crée (POST) ou modifie (PUT /:id) une offre ; le produit d'une offre ne change pas. */
    enregistrerOffre: action("L'offre n'a pas pu être enregistrée.", async (req) => {
        const s = semencier(req)
        const offre = req.params.id ? await trouver(OffresIntrants, { id: entier(req.params.id) || 0, id_semencier: s.id }, 'Offre introuvable.') : null
        const p: any = await Intrants.findOne({ where: { id: offre ? offre.toJSON().id_intrant : entier((req.body as any)?.id_intrant) || 0 }, raw: true })
        if (!p || !p.en_vente || raisonNonVendable(p)) throw new Refus(H.NotAcceptable, "Ce produit n'est pas proposé à la vente par HewAgri.")
        if (!vendFamille(s, p.famille)) throw new Refus(H.Forbidden, `Votre compte n'est pas autorisé à vendre : ${FAMILLES[p.famille].toLowerCase()}.`)
        const { champs } = valider(normaliserOffre(req.body, p.famille))
        const o = offre ? await offre.update(champs!) : await OffresIntrants.create({ ...champs, id_semencier: s.id, id_intrant: p.id })
        return offreGestion(o.toJSON())
    }),

    supprimerOffre: action("L'offre n'a pas pu être supprimée.", async (req) => {
        await (await trouver(OffresIntrants, { id: entier(req.params.id) || 0, id_semencier: semencier(req).id }, 'Offre introuvable.')).destroy()
        return 'Offre supprimée.'
    }),

    mesCommandes: action('Vos commandes ne peuvent pas être chargées.', async (req) =>
        vuesCommandes(await CommandesIntrants.findAll({ where: { id_semencier: semencier(req).id, date_paiement: { [Op.ne]: null } } as any, order: [['id', 'DESC']], raw: true }) as any[])),

    avancerCommande: action("La commande n'a pas pu être mise à jour.", async (req) => {
        const statut = String((req.body as any)?.statut ?? '')
        const c = await trouver(CommandesIntrants, { id: entier(req.params.id) || 0, id_semencier: semencier(req).id }, 'Commande introuvable.')
        const avant = c.toJSON()
        if (!(SUITE_COMMANDE[avant.statut] || []).includes(statut)) throw new Refus(H.Conflict, 'Cette étape ne suit pas le statut actuel de la commande.')
        const [n] = await CommandesIntrants.update({ statut, ...(statut === 'livree' ? { date_livraison: new Date() } : {}) }, { where: { id: avant.id, statut: avant.statut } })
        if (!n) throw new Refus(H.Conflict, "La commande vient d'être modifiée. Rechargez la page.")
        const TEXTES: Record<string, string> = {
            prete: avant.remise === 'retrait' ? `est prête : retirez-la chez ${semencier(req).nom} (${semencier(req).adresse})` : `est prête et part bientôt en livraison`,
            expediee: 'est en cours de livraison', livree: `vous a été remise. Un problème ? Appelez HewAgri`,
        }
        envoyerSms(avant.acheteur_phone, `Votre commande ${avant.reference} ${TEXTES[statut]}.`)
        return (await vuesCommandes([{ ...avant, statut }]))[0]
    }),

    /* ---------------------------- Administration ---------------------------- */

    adminCategories: action('Les catégories ne peuvent pas être chargées.', async () => {
        const [rows, n] = await Promise.all([CategoriesIntrants.findAll({ order: [['famille', 'DESC'], ['ordre', 'ASC'], ['nom', 'ASC']], raw: true }) as Promise<any[]>, Intrants.count({ group: ['id_categorie'] } as any) as any])
        const N = new Map((n as any[]).map((x) => [Number(x.id_categorie), Number(x.count)]))
        return rows.map((c) => ({ ...categorieVue(c), produits: N.get(c.id) || 0 }))
    }),
    enregistrerCategorie: action("La catégorie n'a pas pu être enregistrée.", async (req) => {
        const b = req.body as any, nom = texte(b?.nom, 80), c = req.params.id ? await trouver(CategoriesIntrants, { id: entier(req.params.id) || 0 }, 'Catégorie introuvable.') : null
        if (nom.length < 2) throw new Refus(H.NotAcceptable, 'Indiquez le nom de la catégorie.')
        const famille = c ? c.toJSON().famille : b?.famille
        if (!FAMILLES[famille]) throw new Refus(H.NotAcceptable, 'Choisissez la famille : semences ou produits phytosanitaires.')
        const doublon: any = await CategoriesIntrants.findOne({ where: { famille, nom }, raw: true })
        if (doublon && doublon.id !== c?.toJSON().id) throw new Refus(H.Conflict, 'Cette catégorie existe déjà.')
        const champs = { famille, nom, slug: await slugLibre(CategoriesIntrants, slugifier(nom), c?.toJSON().id), description: texte(b?.description, 400) || null, ordre: Math.max(0, Math.trunc(Number(b?.ordre)) || 0), actif: b?.actif !== false }
        return categorieVue((c ? await c.update(champs) : await CategoriesIntrants.create(champs)).toJSON())
    }),
    supprimerCategorie: action("La catégorie n'a pas pu être supprimée.", async (req) => {
        const c = await trouver(CategoriesIntrants, { id: entier(req.params.id) || 0 }, 'Catégorie introuvable.')
        const n = await Intrants.count({ where: { id_categorie: c.toJSON().id } })
        if (n) throw new Refus(H.Conflict, `Cette catégorie contient ${n} produit(s) : déplacez-les ou désactivez-la.`)
        await c.destroy()
        return 'Catégorie supprimée.'
    }),

    adminProduits: action('Les produits ne peuvent pas être chargés.', async () => {
        const [rows, C, n] = await Promise.all([Intrants.findAll({ raw: true }) as Promise<any[]>, categories(), OffresIntrants.count({ group: ['id_intrant'] } as any) as any])
        const N = new Map((n as any[]).map((x) => [Number(x.id_intrant), Number(x.count)]))
        return rows.map((p) => ({ ...produitVue(p, C), blocage: raisonNonVendable(p), offres: N.get(p.id) || 0 })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
    }),
    adminProduit: action('La fiche ne peut pas être chargée.', async (req) => {
        const p = (await trouver(Intrants, { id: entier(req.params.id) || 0 }, 'Produit introuvable.')).toJSON()
        return { ...produitDetail(p, await categories()), blocage: raisonNonVendable(p) }
    }),
    enregistrerProduit: action("Le produit n'a pas pu être enregistré.", async (req) => {
        const b = req.body as any, p = req.params.id ? await trouver(Intrants, { id: entier(req.params.id) || 0 }, 'Produit introuvable.') : null
        const c: any = await CategoriesIntrants.findOne({ where: { id: entier(b?.id_categorie) || 0 }, raw: true })
        if (!c) throw new Refus(H.NotAcceptable, 'Choisissez la catégorie.')
        if (p && p.toJSON().famille !== c.famille) throw new Refus(H.NotAcceptable, 'Un produit ne peut pas passer des semences aux produits phytosanitaires.')
        const { champs } = valider(normaliserIntrant(b, c.famille))
        const slug = p ? p.toJSON().slug : await slugLibre(Intrants, slugifier(`${c.nom} ${champs!.nom}`))
        // Une fiche devenue incomplète quitte la vente.
        const en_vente = Boolean(p?.toJSON().en_vente) && !raisonNonVendable(champs)
        const x = (p ? await p.update({ ...champs, id_categorie: c.id, en_vente }) : await Intrants.create({ ...champs, id_categorie: c.id, slug, images: [], en_vente: false })).toJSON()
        return { ...produitDetail(x, await categories()), blocage: raisonNonVendable(x) }
    }),
    /** Propose à la vente, ou retire, un ou plusieurs produits ; ceux dont la fiche bloque sont laissés de côté. */
    basculerVente: action("La mise en vente n'a pas pu être modifiée.", async (req) => {
        const b = req.body as any, ids = lireListe(b?.ids).map(entier).filter(Boolean).slice(0, 1000), en_vente = Boolean(b?.en_vente)
        const rows: any[] = await Intrants.findAll({ where: { id: ids as number[] }, raw: true })
        if (!rows.length) throw new Refus(H.NotAcceptable, 'Choisissez au moins un produit.')
        const bons = en_vente ? rows.filter((p) => !raisonNonVendable(p)) : rows
        if (!bons.length) throw new Refus(H.NotAcceptable, rows.length === 1 ? raisonNonVendable(rows[0])! : 'Aucun de ces produits ne peut être vendu : complétez leurs fiches.')
        await Intrants.update({ en_vente }, { where: { id: bons.map((p) => p.id) } })
        const reste = rows.length - bons.length
        return `${bons.length} produit(s) ${en_vente ? 'proposé(s) à la vente' : 'retiré(s) de la vente'}.${reste ? ` ${reste} laissé(s) de côté : fiche incomplète.` : ''}`
    }),
    supprimerProduit: action("Le produit n'a pas pu être supprimé.", async (req) => {
        const p = await trouver(Intrants, { id: entier(req.params.id) || 0 }, 'Produit introuvable.')
        if (await OffresIntrants.count({ where: { id_intrant: p.toJSON().id } })) throw new Refus(H.Conflict, 'Des semenciers vendent ce produit : retirez-le plutôt de la vente.')
        await p.update({ en_vente: false }); await p.destroy()
        return 'Produit supprimé.'
    }),
    ajouterImage: action("La photo n'a pas pu être ajoutée.", async (req) => {
        const fichier = (req as any).files?.image
        if (!fichier || Array.isArray(fichier)) throw new Refus(H.NotAcceptable, 'Choisissez une photo.')
        const p = await trouver(Intrants, { id: entier(req.params.id) || 0 }, 'Produit introuvable.'), images = lireListe(p.toJSON().images)
        if (images.length >= MAX_IMAGES) throw new Refus(H.NotAcceptable, `${MAX_IMAGES} photos au plus par produit.`)
        const nom = generateFilename({ prefix: 'intrant', tempname: 'photo.jpg' })
        try {
            await sharp(fichier.data).rotate().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toFile(path.join(DOSSIER_IMAGES, nom))
        } catch (error) { log(error); throw new Refus(H.NotAcceptable, "Cette photo n'est pas lisible. Choisissez une image JPG, PNG ou WebP.") }
        await p.update({ images: [...images, `__assets/as_assets/${nom}`] })
        return { images: [...images, `__assets/as_assets/${nom}`] }
    }),
    retirerImage: action("La photo n'a pas pu être retirée.", async (req) => {
        const p = await trouver(Intrants, { id: entier(req.params.id) || 0 }, 'Produit introuvable.'), images: string[] = lireListe(p.toJSON().images)
        const chemin = images.find((x) => path.basename(x) === req.params.nom)
        if (!chemin) throw new Refus(H.NotFound, 'Photo introuvable.')
        await p.update({ images: images.filter((x) => x !== chemin) })
        supprimerFichier(chemin)
        return { images: images.filter((x) => x !== chemin) }
    }),

    adminSemenciers: action('Les semenciers ne peuvent pas être chargés.', async () => {
        const [rows, n] = await Promise.all([Semenciers.findAll({ order: [['id', 'DESC']], raw: true }) as Promise<any[]>, OffresIntrants.count({ group: ['id_semencier'] } as any) as any])
        const N = new Map((n as any[]).map((x) => [Number(x.id_semencier), Number(x.count)])), L = await lieuxDe(rows)
        return rows.map((s) => ({ ...semencierVue(s, L), offres: N.get(s.id) || 0 }))
    }),
    /** Valide une demande : le compte existant du numéro devient semencier, sinon un compte est créé et son code PIN envoyé. */
    validerSemencier: action("La demande n'a pas pu être validée.", async (req) => {
        const s = await trouver(Semenciers, { id: entier(req.params.id) || 0 }, 'Demande introuvable.'), d = s.toJSON()
        if (d.statut !== 'en_attente') throw new Refus(H.Conflict, 'Cette demande a déjà été traitée.')
        const phone = fillphone({ phone: d.phone })
        let idUser = ((await Users.findOne({ where: { phone }, attributes: ['id'] }))?.toJSON() as any)?.id as number | undefined
        let pin: string | null = null
        if (idUser) {
            if (await Semenciers.findOne({ where: { id_user: idUser } })) throw new Refus(H.Conflict, 'Ce numéro a déjà un compte semencier.')
        } else {
            do { pin = genererCodeChiffres(4) } while (pinTropSimple(pin))
            const secret = await hashPWD({ plaintext: pin })
            // L'email est unique dans les comptes : déjà pris, il reste seulement dans la fiche du semencier.
            const emailPris = d.email ? await Users.findOne({ where: { email: d.email }, attributes: ['id'] }) : null
            idUser = ((await Users.create({ uuid: uuidv4(), nom: d.nom, postnom: '---', phone, email: emailPris ? null : d.email, password: secret, pin_hash: secret, isvalidated: 1 } as any)).toJSON() as any).id
        }
        if (!(await Hasroles.findOne({ where: { TblEcomUserId: idUser, TblEcomRoleId: ROLE_SEMENCIER } as any }))) {
            let resultat: any = null
            await Services.addRoleToUser({ inputs: { idroles: [ROLE_SEMENCIER], iduser: idUser! }, transaction: undefined as any, cb: (_e: any, r: any) => { resultat = r } })
            if (resultat && resultat.code !== 200) log('Rôle semencier non attribué', resultat)
        }
        await s.update({ statut: 'active', motif_rejet: null, id_user: idUser, traite_par: moi(req), date_traitement: new Date() })
        Services.onSendSMS({ is_flash: false, to: phone, content: messageCompte({ nom: d.nom, phone, pin }), nature: pin ? 'otp' : 'notification' } as any).catch((e: any) => log(e))
        return pin ? `Compte semencier créé : le code PIN est envoyé par SMS au ${phone}.` : `Le compte existant du ${phone} est maintenant semencier ; un SMS l'en informe.`
    }),
    rejeterSemencier: action("La demande n'a pas pu être rejetée.", async (req) => {
        const motif = texte((req.body as any)?.motif, 500)
        if (motif.length < 3) throw new Refus(H.NotAcceptable, 'Indiquez le motif du rejet.')
        const s = await trouver(Semenciers, { id: entier(req.params.id) || 0 }, 'Demande introuvable.')
        if (s.toJSON().statut !== 'en_attente') throw new Refus(H.Conflict, 'Cette demande a déjà été traitée.')
        await s.update({ statut: 'rejetee', motif_rejet: motif, traite_par: moi(req), date_traitement: new Date() })
        envoyerSms(s.toJSON().phone, `Bonjour ${s.toJSON().nom}, votre demande de compte semencier HewAgri n'a pas été acceptée. Motif : ${motif}. Vous pouvez envoyer une nouvelle demande sur kivugreen.cd/espace-semencier.`)
        return 'Demande rejetée.'
    }),
    /** Commission, familles autorisées, suspension. Les commandes déjà passées gardent leur commission. */
    reglerSemencier: action("Le semencier n'a pas pu être mis à jour.", async (req) => {
        const b = req.body as any, s = await trouver(Semenciers, { id: entier(req.params.id) || 0 }, 'Semencier introuvable.'), d = s.toJSON()
        const champs: any = {}
        if (b?.taux_commission !== undefined) {
            const t = Number(b.taux_commission)
            if (!(t >= 0 && t <= 50)) throw new Refus(H.NotAcceptable, 'La commission est comprise entre 0 et 50 %.')
            champs.taux_commission = Math.round(t * 100) / 100
        }
        for (const k of ['vend_semences', 'vend_phyto']) if (b?.[k] !== undefined) champs[k] = Boolean(b[k])
        if (b?.actif !== undefined) {
            if (!['active', 'inactive'].includes(d.statut)) throw new Refus(H.Conflict, "Traitez d'abord la demande.")
            champs.statut = b.actif ? 'active' : 'inactive'
        }
        await s.update(champs)
        return 'Semencier mis à jour.'
    }),

    adminOffres: action('Les offres ne peuvent pas être chargées.', async () => {
        const rows: any[] = await OffresIntrants.findAll({ order: [['id', 'DESC']], raw: true })
        const [P, S, C] = await Promise.all([Intrants.findAll({ where: { id: rows.map((o) => o.id_intrant) }, paranoid: false, raw: true }) as Promise<any[]>, Semenciers.findAll({ raw: true }) as Promise<any[]>, categories()])
        const Pm = parId(P), Sm = parId(S)
        return rows.map((o) => ({ ...offreGestion(o), produit: produitVue(Pm.get(o.id_intrant), C), semencier: { id: o.id_semencier, nom: Sm.get(o.id_semencier)?.nom, statut: Sm.get(o.id_semencier)?.statut } }))
    }),
    modererOffre: action("L'offre n'a pas pu être mise à jour.", async (req) => {
        const suspendre = Boolean((req.body as any)?.suspendre), motif = texte((req.body as any)?.motif, 500)
        if (suspendre && motif.length < 3) throw new Refus(H.NotAcceptable, 'Indiquez le motif : il est montré au semencier.')
        await (await trouver(OffresIntrants, { id: entier(req.params.id) || 0 }, 'Offre introuvable.')).update({ suspendue: suspendre, motif_suspension: suspendre ? motif : null })
        return suspendre ? 'Offre suspendue.' : 'Offre rétablie.'
    }),

    adminCommandes: action('Les commandes ne peuvent pas être chargées.', async () => vuesCommandes(await CommandesIntrants.findAll({ order: [['id', 'DESC']], limit: 1000, raw: true }) as any[])),
    /** Annule et rend le stock ; un paiement déjà reçu est à rembourser à la main. */
    annulerCommande: action("La commande n'a pas pu être annulée.", async (req) => {
        const motif = texte((req.body as any)?.motif, 500)
        if (motif.length < 3) throw new Refus(H.NotAcceptable, "Indiquez le motif de l'annulation.")
        const c = await connect.transaction(async (transaction) => {
            const x = await trouver(CommandesIntrants, { id: entier(req.params.id) || 0 }, 'Commande introuvable.', { transaction, lock: transaction.LOCK.UPDATE }), d = x.toJSON()
            if (['livree', 'annulee'].includes(d.statut)) throw new Refus(H.Conflict, 'Cette commande est déjà terminée.')
            // Un lot qui manquait déjà n'est pas rendu : son stock n'était pas sorti en entier.
            if (d.date_paiement && !d.stock_insuffisant) await mouvementStock(d.id, 1, transaction)
            await x.update({ statut: 'annulee', motif_annulation: motif }, { transaction })
            return d
        })
        envoyerSms(c.acheteur_phone, `Votre commande ${c.reference} est annulée. Motif : ${motif}.${c.date_paiement ? ' HewAgri vous contacte pour le remboursement.' : ''}`)
        return c.date_paiement ? `Commande annulée. À rembourser : ${Number(c.total)} ${c.devise}.` : 'Commande annulée.'
    }),
    /** Note le versement fait au semencier, commission déduite ; aucun argent n'est envoyé d'ici. */
    noterVersement: action("Le versement n'a pas pu être noté.", async (req) => {
        const reference = texte((req.body as any)?.reference, 120)
        if (reference.length < 2) throw new Refus(H.NotAcceptable, 'Indiquez la référence du versement.')
        const [n] = await CommandesIntrants.update({ verse_le: new Date(), versement_reference: reference }, { where: { id: entier(req.params.id) || 0, statut: 'livree', verse_le: null } as any })
        if (!n) throw new Refus(H.Conflict, 'Seule une commande remise au client et pas encore versée peut être réglée.')
        return 'Versement noté.'
    }),
}
