/**
 * Rassemble les données réelles d'un dossier de crédit pour l'espace banque
 * (fiche détaillée) : profil et KYC, adhésions, livraisons, stock, ventes,
 * cash flow, historique de remboursement, puis la synthèse de décision
 * (helper.analysecredit.ts). Lecture seule.
 */
import path from 'path'
import { Op } from 'sequelize'
import { Users, Parcelles } from '../__models'
import { Cooperatives } from '../__models/model.cooperatives'
import { Credits } from '../__models/model.credits'
import { Hasmembers } from '../__models/model.hasmembers'
import { Historiquesmembersstocks } from '../__models/model.histories'
import { Hasproducts } from '../__models/model.hasproducts'
import { Produits } from '../__models/model.produits'
import { Unites } from '../__models/model.unitemesures'
import { DepensesProduction } from '../__models/model.depensesproduction'
import { Commandes } from '../__models/model.commandes'
import { Extras } from '../__models/model.extras'
import { Configs } from '../__models/model.configs'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { Villages } from '../__models/model.villages'
import { Services } from './serives.all'
import { calculerDSCRBancable } from '../__helpers/helper.cashflowbancable'
import { resumerLivraisons, enCDF, moisEcoules, comportementRemboursement, syntheseDecision, LivraisonAnalyse, confianceDossier, echeancier, risquesDossier } from '../__helpers/helper.analysecredit'
import { calculerIndiceFormalisation, CATEGORIES_DOCUMENTS, LIBELLES_CATEGORIES_DOCUMENTS } from '../__helpers/helper.formalisation'

const json = (r: any) => (r && typeof r.toJSON === 'function' ? r.toJSON() : r)
const lireJSON = (v: any) => { if (v == null || typeof v !== 'string') return v ?? null; try { return JSON.parse(v) } catch { return v } }
const nomComplet = (u: any) => [u?.nom, u?.postnom, u?.prenom].filter((x) => x && x !== '---').join(' ')
// Ventes encaissées : commandes payées (3, livrables) ou livrées (4).
const ETATS_VENTE_ENCAISSEE = [3, 4]
const ETATS_COMMANDE: Record<number, string> = { 0: 'En attente', 1: 'Confirmée', 2: 'En préparation', 3: 'Payée', 4: 'Livrée' }

async function tauxChange(): Promise<number | null> {
    const c = json(await Configs.findOne({ order: [['id', 'DESC']] }))
    return Number(c?.taux_change) || null
}

/** Prix de vente coopérative par produit (CDF), pour la valeur indicative. */
async function indexPrix(taux: number | null) {
    const rows = (await Hasproducts.findAll({ attributes: ['TblEcomProduitId', 'TblEcomCooperativeId', 'prix_unitaire', 'currency'] })).map(json)
    const parCoop = new Map<string, number[]>(), parProduit = new Map<number, number[]>()
    for (const r of rows) {
        const prix = enCDF(Number(r.prix_unitaire) || 0, r.currency, taux)
        if (!prix) continue
        const k = `${r.TblEcomCooperativeId}-${r.TblEcomProduitId}`
        parCoop.set(k, [...(parCoop.get(k) || []), prix])
        parProduit.set(r.TblEcomProduitId, [...(parProduit.get(r.TblEcomProduitId) || []), prix])
    }
    const moy = (l?: number[]) => (l && l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
    return (id_coop: number, id_produit: number) => moy(parCoop.get(`${id_coop}-${id_produit}`)) ?? moy(parProduit.get(id_produit))
}

async function livraisonsAnalysees(where: any, taux: number | null) {
    const [rows, prix] = await Promise.all([
        Historiquesmembersstocks.findAll({ where, order: [['date_production', 'DESC']] }),
        indexPrix(taux),
    ])
    const lignes = rows.map(json)
    const idsProduits = Array.from(new Set(lignes.map((l: any) => l.TblEcomProduitId).filter(Boolean)))
    const idsUnites = Array.from(new Set(lignes.map((l: any) => l.TblEcomUnitesmesureId).filter(Boolean)))
    const [produits, unites] = await Promise.all([
        idsProduits.length ? Produits.findAll({ where: { id: idsProduits }, attributes: ['id', 'produit'] }) : [],
        idsUnites.length ? Unites.findAll({ where: { id: idsUnites }, attributes: ['id', 'unity'] }) : [],
    ])
    const nomProduit = new Map((produits as any[]).map((p) => [json(p).id, json(p).produit]))
    const nomUnite = new Map((unites as any[]).map((u) => [json(u).id, json(u).unity]))
    const analyse: LivraisonAnalyse[] = lignes.map((l: any) => ({
        date: l.date_production || l.createdAt,
        quantite: Number(l.qte) || 0,
        produit: nomProduit.get(l.TblEcomProduitId) || null,
        unite: nomUnite.get(l.TblEcomUnitesmesureId) || null,
        montant_cdf: l.montant_cdf != null ? Number(l.montant_cdf) : null,
        prix_indicatif_cdf: prix(l.TblEcomCooperativeId, l.TblEcomProduitId),
        membre: l.TblEcomUserId ?? null,
    }))
    const resume = resumerLivraisons(analyse)
    const dernieres = analyse.slice(0, 12).map((l, i) => ({
        date: l.date, produit: l.produit, quantite: l.quantite, unite: l.unite,
        montant_cdf: l.montant_cdf, valeur_indicative_cdf: l.montant_cdf == null && l.prix_indicatif_cdf != null ? Math.round(l.quantite * l.prix_indicatif_cdf) : null,
        id_cooperative: lignes[i].TblEcomCooperativeId, membre: lignes[i].TblEcomUserId,
    }))
    return { resume, dernieres, lignes }
}

/** DSCR réel (montants enregistrés) et indicatif (valeur estimée), sur le montant demandé en CDF. */
function dscrs({ cashflow, resume, montant_cdf, periode }: { cashflow: any, resume: any, montant_cdf: number | null, periode: number }) {
    const reelMoy = Number(cashflow?.cash_flow_net_moyen_par_saison_cdf) || 0
    const reel = montant_cdf && reelMoy > 0 ? calculerDSCRBancable({ cash_flow_net_moyen_par_saison: reelMoy, montant_credit_demande: montant_cdf, periode_remboursement_mois: periode }) : null
    const saisonsValorisees = (resume?.par_saison || []).filter((s: any) => s.valeur_cdf != null)
    const indicatifMoy = saisonsValorisees.length ? saisonsValorisees.reduce((a: number, s: any) => a + s.valeur_cdf, 0) / saisonsValorisees.length : 0
    const indicatif = montant_cdf && indicatifMoy > 0 ? calculerDSCRBancable({ cash_flow_net_moyen_par_saison: indicatifMoy, montant_credit_demande: montant_cdf, periode_remboursement_mois: periode }) : null
    return { reel, indicatif, revenu_moyen_saison_indicatif_cdf: indicatifMoy ? Math.round(indicatifMoy) : null }
}

// ---------- Pièces jointes ----------
// La banque ne reçoit jamais le chemin du fichier : seulement un code (A1, B2...)
// servi par GET /credits/banque/credit/:id/piece/:code après contrôle d'accès.
export interface PieceJointe { code: string, libelle: string, categorie: string, format: 'image' | 'pdf' | 'autre', date_ajout: string | null, fichier: string }

const formatFichier = (f: string): PieceJointe['format'] => /\.(jpe?g|png|webp|gif)$/i.test(f) ? 'image' : /\.pdf$/i.test(f) ? 'pdf' : 'autre'

const PIECES_KYC: Array<[string, string]> = [
    ['photo_kyc', 'Photo d’identité'],
    ['piece_identite_recto', 'Pièce d’identité (recto)'],
    ['piece_identite_verso', 'Pièce d’identité (verso)'],
    ['photo_carte_identite', 'Carte d’identité'],
    ['selfie_avec_piece', 'Selfie avec la pièce'],
    ['justificatif_domicile', 'Justificatif de domicile'],
]

export function piecesJointesMembre(ex: any): PieceJointe[] {
    return PIECES_KYC.filter(([champ]) => typeof ex?.[champ] === 'string' && ex[champ].trim())
        .map(([champ, libelle], i) => ({ code: `B${i + 1}`, libelle, categorie: champ, format: formatFichier(ex[champ]), date_ajout: ex.date_verification_documents || null, fichier: ex[champ] }))
}

export function piecesJointesCooperative(c: any): PieceJointe[] {
    const docs = Array.isArray(lireJSON(c?.documents)) ? lireJSON(c.documents) : []
    const liste: Array<Omit<PieceJointe, 'code'>> = []
    if (typeof c?.file === 'string' && c.file.trim()) liste.push({ libelle: 'Document légal déposé à l’inscription', categorie: 'document_creation', format: formatFichier(c.file), date_ajout: c.createdAt ? String(c.createdAt).slice(0, 10) : null, fichier: c.file })
    for (const d of docs) {
        if (!d?.fichier) continue
        liste.push({ libelle: d.libelle || LIBELLES_CATEGORIES_DOCUMENTS[d.categorie] || d.categorie, categorie: d.categorie, format: formatFichier(d.fichier), date_ajout: d.date_ajout || null, fichier: d.fichier })
    }
    return liste.map((x, i) => ({ code: `A${i + 1}`, ...x }))
}

/** Chemin absolu d'une pièce, limité au dossier des fichiers téléversés. */
export function cheminPiece(fichier: string): string | null {
    const racine = path.resolve('src/__assets')
    const relatif = String(fichier).replace(/^\/+/, '').replace(/^src\//, '').replace(/^__assets\//, '')
    const abs = path.resolve(racine, relatif)
    return abs.startsWith(racine + path.sep) ? abs : null
}

const sansFichier = (l: PieceJointe[]) => l.map(({ fichier, ...x }) => x)

// ---------- Garanties ----------
function analyseGaranties(credit: any, montant_cdf: number | null) {
    const liste = (Array.isArray(lireJSON(credit.garanties)) ? lireJSON(credit.garanties) : []) as any[]
    const chiffrees = liste.filter((g) => Number(g?.valeur_cdf) > 0)
    const total = chiffrees.reduce((t, g) => t + Number(g.valeur_cdf), 0)
    return {
        liste: liste.map((g) => ({ code: g?.code, libelle: g?.libelle || g?.code, valeur_cdf: Number(g?.valeur_cdf) > 0 ? Math.round(Number(g.valeur_cdf)) : null })),
        total_cdf: Math.round(total),
        couverture_pct: montant_cdf && total > 0 ? Math.round((total / montant_cdf) * 1000) / 10 : null,
        non_chiffrees: liste.length - chiffrees.length,
    }
}

function partPremierProduit(resume: any): number | null {
    const tot = Number(resume?.quantite_totale) || 0
    const p = resume?.par_produit?.[0]
    return tot > 0 && p ? Math.round((p.quantite / tot) * 1000) / 10 : null
}

function parcellesResume(rows: any[]) {
    const liste = rows.map(json).map((p: any, i: number) => ({
        code: p.code_parcelle || `P${i + 1}`, culture: p.culture_libre || p.culture || null, superficie_ha: p.superficie_ha != null ? Number(p.superficie_ha) : null,
        lieu: p.adresse || null, tenure: p.tenure_fonciere || null, saison: p.campagne ? `${p.campagne}${p.annee ? ' ' + p.annee : ''}` : null,
        gps: p.gps_latitude != null && p.gps_longitude != null, rendement: p.rendement_observe != null ? `${p.rendement_observe} ${p.unite_rendement || ''}`.trim() : null,
    }))
    return { liste, total_ha: Math.round(liste.reduce((t, p) => t + (p.superficie_ha || 0), 0) * 100) / 100, gps: liste.filter((p) => p.gps).length }
}

function historiqueCredits(rows: any[], id_exclu: number) {
    return rows.filter((h) => h.id !== id_exclu).map((h) => ({
        id: h.id, montant: h.montant, currency: h.currency, status: h.status, motif: h.motif,
        statut_remboursement: h.statut_remboursement, date: h.createdat || h.created_at,
        date_validation: h.date_validation, date_echeance: h.date_echeance, retard_max_jours: h.retard_max_jours,
        periode_remboursement: h.periode_remboursement,
    }))
}

export async function analyserDossierMembre(credit: any) {
    const id_membre = credit.id_user
    const taux = await tauxChange()
    const [userRow, extra, adhesionsRows, creditsRows, depensesRows, livraisons, cashflowActuel, parcellesRows] = await Promise.all([
        Users.findOne({ where: { id: id_membre } }),
        Extras.findOne({ where: { id_user: id_membre }, order: [['id', 'DESC']] }),
        Hasmembers.findAll({ where: { TblEcomUserId: id_membre } }),
        Credits.findAll({ where: { id_user: id_membre }, order: [['id', 'DESC']] }),
        DepensesProduction.findAll({ where: { TblEcomUserId: id_membre } }),
        livraisonsAnalysees({ TblEcomUserId: id_membre }, taux),
        Services.calculerCashFlowBancableActuelMembre({ id_membre }).catch(() => null),
        Parcelles.findAll({ where: { id_user: id_membre } }).catch(() => []),
    ])
    const u = json(userRow) || {}
    const ex = json(extra) || {}
    const adhesions = adhesionsRows.map(json)
    const coops = adhesions.length ? (await Cooperatives.findAll({ where: { id: adhesions.map((a: any) => a.TblEcomCooperativeId) }, attributes: ['id', 'cooperative', 'sigle', 'isformel', 'statut'] })).map(json) : []
    const coopParId = new Map(coops.map((c: any) => [c.id, c]))
    const [prov, terr, vill] = await Promise.all([
        u.idprovince ? Provinces.findOne({ where: { id: u.idprovince }, attributes: ['province'] }) : null,
        u.idterritoire ? Territoires.findOne({ where: { id: u.idterritoire }, attributes: ['territoire'] }) : null,
        u.idvillage ? Villages.findOne({ where: { id: u.idvillage }, attributes: ['village'] }) : null,
    ])
    const credits = creditsRows.map(json)
    const depenses = depensesRows.map(json)
    const adhesionDossier = adhesions.find((a: any) => a.TblEcomCooperativeId === credit.id_cooperative) || adhesions[0]
    const dateAdhesion = adhesionDossier?.date_adhesion || adhesionDossier?.createdAt || u.createdAt

    const snapshot = lireJSON(credit.cashflow_snapshot)
    const cashflow = snapshot || cashflowActuel
    const montant_cdf = enCDF(Number(credit.montant) || 0, credit.currency, taux)
    const periode = Number(credit.periode_remboursement) || 0
    const d = dscrs({ cashflow, resume: livraisons.resume, montant_cdf, periode })
    const remboursement = comportementRemboursement(credits.filter((c: any) => c.id !== credit.id), taux)
    const kyc_verifie = u.statut_verification === 'verifie' || ex.documents_verifies === true || ex.documents_verifies === 1
    const consentement = !!(u.consent_kyc || u.consent_accepted)
    const garanties = analyseGaranties(credit, montant_cdf)
    const pieces = piecesJointesMembre(ex)
    const parcelles = parcellesResume(parcellesRows as any[])

    const synthese = syntheseDecision({
        type: 'membre', montant_cdf, periode_mois: periode,
        kyc_completion_pct: Number(u.kyc_completion) || 0, consentement,
        couverture_garanties_pct: garanties.couverture_pct, garanties_non_chiffrees: garanties.non_chiffrees,
        dscr_reel: d.reel?.dscr ?? (credit.dscr_snapshot != null ? Number(credit.dscr_snapshot) : null),
        dscr_indicatif: d.indicatif?.dscr ?? null,
        revenu_annuel_indicatif_cdf: livraisons.resume.revenu_annuel_indicatif_cdf,
        jours_depuis_derniere_livraison: livraisons.resume.jours_depuis_derniere,
        saisons_actives: livraisons.resume.saisons_actives,
        tendance_pct: livraisons.resume.tendance_pct,
        depenses_declarees: depenses.length,
        anciennete_mois: moisEcoules(dateAdhesion),
        kyc_verifie,
        cotisation_a_jour: adhesionDossier ? adhesionDossier.is_payed === 1 : null,
        remboursement,
    })

    return {
        demandeur: {
            type: 'membre', id: u.id, nom: nomComplet(u), phone: u.phone, email: u.email, sexe: u.sexe,
            date_naissance: u.date_naiss, age: u.date_naiss ? Math.floor((moisEcoules(u.date_naiss) || 0) / 12) : null,
            etat_civil: u.etat_civil, taille_menage: u.taille_menage,
            localisation: [json(vill)?.village, json(terr)?.territoire, json(prov)?.province].filter(Boolean).join(', ') || u.adresse_lieu_dit || null,
            hectares_cultives: u.hectare_cultive, cultures: u.culturesPhares, type_agriculture: u.typeAgriculture,
            mobile_money: u.telephone_mobile_money ? `${u.operateur_mobile_money || ''} ${u.telephone_mobile_money}`.trim() : null,
            compte_cree_le: u.createdAt,
            kyc: {
                statut: u.statut_verification || 'en_attente', verifie: kyc_verifie, completion_pct: u.kyc_completion ?? null,
                piece: u.type_piece_identite ? `${u.type_piece_identite}${u.numero_piece_identite ? ' n° ' + u.numero_piece_identite : ''}` : null,
                documents: { photo: !!ex.photo_kyc, piece_recto: !!ex.piece_identite_recto, piece_verso: !!ex.piece_identite_verso, selfie: !!ex.selfie_avec_piece, domicile: !!ex.justificatif_domicile },
                date_verification: ex.date_verification_documents || u.date_verification || null,
                consentement: !!(u.consent_kyc || u.consent_accepted),
            },
            proche: u.nom_proche ? { nom: u.nom_proche, lien: u.lien_proche_autre || u.lien_proche, telephone: u.telephone_proche } : null,
            adhesions: adhesions.map((a: any) => ({
                cooperative: coopParId.get(a.TblEcomCooperativeId)?.cooperative || `Coopérative ${a.TblEcomCooperativeId}`,
                id_cooperative: a.TblEcomCooperativeId, principale: !!a.est_principale, statut: a.statut,
                date_adhesion: a.date_adhesion || a.createdAt, anciennete_mois: moisEcoules(a.date_adhesion || a.createdAt),
                cotisation_a_jour: a.is_payed === 1, carte: a.carte ? 'Attribuée' : 'Non attribuée', carte_expire_le: a.date_expiration_carte || null,
            })),
        },
        production: { ...livraisons.resume, dernieres: livraisons.dernieres },
        depenses: { nombre: depenses.length, total_cdf: Math.round(depenses.reduce((s: number, x: any) => s + (Number(x.montant) || 0), 0)), par_poste: depenses.map((x: any) => ({ poste: x.poste, campagne: x.campagne, annee: x.annee, montant: Number(x.montant) || 0 })) },
        cashflow_bancable: cashflow,
        cashflow_source: snapshot ? 'demande' : cashflow ? 'calcul_du_jour' : null,
        dscr: d.reel ? { valeur: d.reel.dscr, niveau: d.reel.niveau, echeance_par_saison_cdf: d.reel.echeance_par_saison_cdf, source: 'reel' } : credit.dscr_snapshot != null ? { valeur: Number(credit.dscr_snapshot), niveau: Number(credit.dscr_snapshot) >= 1.5 ? 'solide' : Number(credit.dscr_snapshot) >= 1.1 ? 'modere' : 'tendu', source: 'demande' } : null,
        dscr_indicatif: d.indicatif ? { valeur: d.indicatif.dscr, niveau: d.indicatif.niveau, echeance_par_saison_cdf: d.indicatif.echeance_par_saison_cdf, revenu_moyen_saison_cdf: d.revenu_moyen_saison_indicatif_cdf } : null,
        remboursement,
        historique: historiqueCredits(credits, credit.id),
        synthese,
        ...complements({
            credit, type: 'membre', montant_cdf, periode, resume: livraisons.resume, synthese, garanties, remboursement,
            kyc_ou_docs_complets: kyc_verifie,
            elements: [
                { libelle: 'Prix réels des livraisons', present: livraisons.resume.lignes_avec_prix > 0 },
                { libelle: 'Dépenses de production déclarées', present: depenses.length > 0 },
                { libelle: 'Identité vérifiée (KYC)', present: kyc_verifie },
                { libelle: 'Consentement au partage des données', present: consentement },
                { libelle: 'Parcelles enregistrées', present: parcelles.liste.length > 0 },
                { libelle: 'Historique de crédit', present: remboursement.accordes > 0 },
                { libelle: 'Garanties chiffrées', present: (garanties.couverture_pct || 0) > 0 },
                { libelle: 'Pièces jointes', present: pieces.length > 0 },
                { libelle: 'Livraisons sur 3 saisons', present: livraisons.resume.saisons_actives >= 3 },
            ],
        }),
        parcelles,
        pieces_jointes: sansFichier(pieces),
        montant_cdf, taux_change: taux,
    }
}

/** Échéancier, risques, confiance et garanties : communs membre / coopérative. */
function complements({ credit, type, montant_cdf, periode, resume, synthese, garanties, remboursement, kyc_ou_docs_complets, formelle, elements }: any) {
    const confiance = confianceDossier(elements)
    const debut = credit.date_validation ? new Date(credit.date_validation) : new Date()
    return {
        garanties,
        confiance,
        echeancier: montant_cdf ? echeancier({ montant: montant_cdf, periode_mois: periode, debut }) : [],
        echeancier_debut: debut.toISOString().slice(0, 10),
        risques: risquesDossier({
            type, dscr: synthese.dscr_retenu, saisons_actives: resume.saisons_actives, part_premier_produit_pct: partPremierProduit(resume),
            jours_depuis_derniere_livraison: resume.jours_depuis_derniere, couverture_garanties_pct: garanties.couverture_pct,
            devise: credit.currency || 'CDF', remboursement, kyc_ou_docs_complets, formelle,
        }),
    }
}

export async function analyserDossierCooperative(credit: any) {
    const id_cooperative = credit.id_cooperative
    const taux = await tauxChange()
    const [coopRow, membresRows, creditsCoopRows, creditsMembresRows, stockRows, commandesRows, livraisons, cashflowActuel, parcellesRows] = await Promise.all([
        Cooperatives.findOne({ where: { id: id_cooperative } }),
        Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
        Credits.findAll({ where: { id_cooperative, type_credit: 'cooperative' }, order: [['id', 'DESC']] }),
        Credits.findAll({ where: { id_cooperative, type_credit: { [Op.ne]: 'cooperative' } } }),
        Hasproducts.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
        Commandes.findAll({ where: { id_cooperative } }),
        livraisonsAnalysees({ TblEcomCooperativeId: id_cooperative }, taux),
        Services.calculerCashFlowBancableActuelCooperative({ id_cooperative }).catch(() => null),
        Parcelles.findAll({ where: { id_cooperative, id_user: { [Op.is]: null } } as any }).catch(() => []),
    ])
    const c = json(coopRow) || {}
    const membres = membresRows.map(json)
    const users = membres.length ? (await Users.findAll({ where: { id: membres.map((m: any) => m.TblEcomUserId) }, attributes: ['id', 'sexe', 'statut_verification', 'nom', 'postnom', 'prenom'] })).map(json) : []
    const [responsable, prov, terr] = await Promise.all([
        c.id_responsable ? Users.findOne({ where: { id: c.id_responsable }, attributes: ['nom', 'postnom', 'prenom', 'phone', 'email'] }) : null,
        c.id_province ? Provinces.findOne({ where: { id: c.id_province }, attributes: ['province'] }) : null,
        c.id_territoire ? Territoires.findOne({ where: { id: c.id_territoire }, attributes: ['territoire'] }) : null,
    ])
    const actifs = membres.filter((m: any) => (m.statut || 'actif') === 'actif').length
    const femmes = users.filter((x: any) => /^f/i.test(String(x.sexe || ''))).length
    const hommes = users.filter((x: any) => /^(m|h)/i.test(String(x.sexe || ''))).length

    const stock = stockRows.map(json)
    const valeurStock = stock.reduce((s: number, p: any) => s + (Number(p.qte) || 0) * (enCDF(Number(p.prix_unitaire) || 0, p.currency, taux) || 0), 0)
    const commandes = commandesRows.map(json)
    const parEtat = Object.entries(commandes.reduce((acc: Record<number, { nombre: number, montant_cdf: number }>, x: any) => {
        const k = Number(x.state) || 0
        acc[k] = acc[k] || { nombre: 0, montant_cdf: 0 }
        acc[k].nombre += 1
        acc[k].montant_cdf += enCDF(Number(x.prix_total) || 0, x.currency, taux) || 0
        return acc
    }, {})).map(([etat, v]) => ({ etat: Number(etat), libelle: ETATS_COMMANDE[Number(etat)] || `État ${etat}`, nombre: v.nombre, montant_cdf: Math.round(v.montant_cdf) }))
    const encaissees = commandes.filter((x: any) => ETATS_VENTE_ENCAISSEE.includes(Number(x.state)))
    const ventesEncaissees = encaissees.reduce((s: number, x: any) => s + (enCDF(Number(x.prix_total) || 0, x.currency, taux) || 0), 0)

    const creditsCoop = creditsCoopRows.map(json)
    const creditsMembres = creditsMembresRows.map(json)
    const snapshot = lireJSON(credit.cashflow_snapshot)
    const cashflow = snapshot || cashflowActuel
    const montant_cdf = enCDF(Number(credit.montant) || 0, credit.currency, taux)
    const periode = Number(credit.periode_remboursement) || 0
    // Le revenu propre d'une coopérative est sa marge (commission sur les ventes
    // de ses membres), pas la valeur des livraisons qui revient aux producteurs.
    const tauxCommission = Number(c.taux_commission_vente) || 0
    const resumeMarge = {
        ...livraisons.resume,
        par_saison: livraisons.resume.par_saison.map((x: any) => ({ ...x, valeur_cdf: x.valeur_cdf == null || tauxCommission <= 0 ? null : (x.valeur_cdf * tauxCommission) / 100 })),
    }
    const d = dscrs({ cashflow, resume: resumeMarge, montant_cdf, periode })
    const remboursement = comportementRemboursement(creditsCoop.filter((x: any) => x.id !== credit.id), taux)
    const remboursementMembres = comportementRemboursement(creditsMembres, taux)

    const formelle = c.isformel === 1 || c.isformel === true
    const docsCoop = Array.isArray(lireJSON(c.documents)) ? lireJSON(c.documents) : []
    const indice = calculerIndiceFormalisation({ isformel: c.isformel, forme_juridique: c.forme_juridique, documents: docsCoop, comptes_bancaires: lireJSON(c.comptes_bancaires), compte_mobile_money_business: !!c.compte_mobile_money_business })
    const obligatoires = indice.documents_obligatoires
    const ratioDocs = obligatoires.length ? obligatoires.filter((x) => x.satisfait).length / obligatoires.length : (docsCoop.length || c.file ? 0.5 : 0)
    const garanties = analyseGaranties(credit, montant_cdf)
    const pieces = piecesJointesCooperative(c)
    const parcelles = parcellesResume(parcellesRows as any[])

    const synthese = syntheseDecision({
        type: 'cooperative', montant_cdf, periode_mois: periode,
        saisons_actives: livraisons.resume.saisons_actives, jours_depuis_derniere_livraison: livraisons.resume.jours_depuis_derniere, tendance_pct: livraisons.resume.tendance_pct,
        indice_formalisation: indice.score_total, documents_obligatoires_ratio: ratioDocs,
        couverture_garanties_pct: garanties.couverture_pct, garanties_non_chiffrees: garanties.non_chiffrees,
        dscr_reel: d.reel?.dscr ?? (credit.dscr_snapshot != null ? Number(credit.dscr_snapshot) : null),
        dscr_indicatif: d.indicatif?.dscr ?? null,
        revenu_annuel_indicatif_cdf: d.revenu_moyen_saison_indicatif_cdf ? d.revenu_moyen_saison_indicatif_cdf * 3 : null,
        anciennete_mois: moisEcoules(c.date_creation || c.createdAt),
        formelle,
        membres_actifs: actifs,
        remboursement,
    })
    if (tauxCommission <= 0) synthese.donnees_manquantes.push('Taux de commission de la coopérative non renseigné : sa marge sur les ventes ne peut pas être estimée.')
    if (ventesEncaissees > 0) synthese.points_forts.push(`Ventes encaissées sur la plateforme : ${Math.round(ventesEncaissees).toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ')} CDF.`)
    else synthese.points_attention.push('Aucune vente encaissée sur la plateforme.')
    if (remboursementMembres.defauts > 0) synthese.points_attention.push(`${remboursementMembres.defauts} crédit(s) de membres en défaut dans cette coopérative.`)
    if (remboursementMembres.taux_remboursement_pct != null) synthese.points_forts.push(`Taux de remboursement des membres : ${remboursementMembres.taux_remboursement_pct} %.`)

    return {
        demandeur: {
            type: 'cooperative', id: c.id, nom: c.cooperative, sigle: c.sigle, num_enregistrement: c.num_enregistrement,
            forme_juridique: c.forme_juridique, formelle: c.isformel === 1 || c.isformel === true, statut: c.statut,
            phone: c.phone, email: c.email, adresse: c.adresse,
            localisation: [json(terr)?.territoire, json(prov)?.province].filter(Boolean).join(', ') || null,
            date_creation: c.date_creation || c.createdAt, anciennete_mois: moisEcoules(c.date_creation || c.createdAt),
            responsable: responsable ? { nom: nomComplet(json(responsable)), phone: json(responsable).phone, email: json(responsable).email } : null,
            cultures: lireJSON(c.cultures_cultivees), comptes_bancaires: lireJSON(c.comptes_bancaires), mobile_money: c.compte_mobile_money_business || c.mobile_money || null,
            taux_commission_vente: c.taux_commission_vente,
            membres: {
                total: membres.length, declares: c.nombre_membres_declares ?? null, actifs, femmes, hommes,
                cotisations_a_jour: membres.filter((m: any) => m.is_payed === 1).length,
                kyc_verifies: users.filter((x: any) => x.statut_verification === 'verifie').length,
                cartes_attribuees: membres.filter((m: any) => !!m.carte).length,
            },
        },
        production: { ...livraisons.resume, dernieres: livraisons.dernieres.map((l) => ({ ...l, membre: nomComplet(users.find((x: any) => x.id === l.membre)) || null })) },
        stock: {
            produits: stock.length, en_ligne: stock.filter((p: any) => p.est_en_ligne).length,
            valeur_cdf: Math.round(valeurStock),
        },
        ventes: { commandes: commandes.length, par_etat: parEtat.sort((a, b) => a.etat - b.etat), encaissees: encaissees.length, montant_encaisse_cdf: Math.round(ventesEncaissees) },
        cashflow_bancable: cashflow,
        cashflow_source: snapshot ? 'demande' : cashflow ? 'calcul_du_jour' : null,
        dscr: d.reel ? { valeur: d.reel.dscr, niveau: d.reel.niveau, echeance_par_saison_cdf: d.reel.echeance_par_saison_cdf, source: 'reel' } : null,
        dscr_indicatif: d.indicatif ? { valeur: d.indicatif.dscr, niveau: d.indicatif.niveau, echeance_par_saison_cdf: d.indicatif.echeance_par_saison_cdf, revenu_moyen_saison_cdf: d.revenu_moyen_saison_indicatif_cdf, base: `marge de ${tauxCommission} % sur la valeur des livraisons` } : null,
        remboursement,
        remboursement_membres: remboursementMembres,
        historique: historiqueCredits(creditsCoop, credit.id),
        synthese,
        formalisation: {
            formelle,
            statut_juridique: formelle ? 'Formelle (enregistrée)' : 'Informelle',
            forme_juridique: c.forme_juridique || null,
            forme_juridique_libelle: c.forme_juridique ? (CATEGORIES_DOCUMENTS as any)[c.forme_juridique]?.libelle || c.forme_juridique : null,
            num_enregistrement: c.num_enregistrement || null,
            date_creation: c.date_creation || null,
            date_inscription_plateforme: c.createdAt || null,
            indice: indice.score_total, palier: indice.palier,
            composantes: { statut: indice.score_statut, documents: indice.score_documents, import_export: indice.score_import_export, compte: indice.score_rib },
            documents_obligatoires: obligatoires.map((o) => ({ ...o, piece: pieces.find((p) => p.categorie === o.categorie)?.code || null })),
            nb_documents: pieces.length,
            compte_bancaire: Array.isArray(lireJSON(c.comptes_bancaires)) && lireJSON(c.comptes_bancaires).length > 0,
            mobile_money_business: !!c.compte_mobile_money_business,
            recommandations: indice.recommandations,
        },
        ...complements({
            credit, type: 'cooperative', montant_cdf, periode, resume: livraisons.resume, synthese, garanties, remboursement,
            kyc_ou_docs_complets: ratioDocs >= 1, formelle,
            elements: [
                { libelle: 'Prix réels des livraisons', present: livraisons.resume.lignes_avec_prix > 0 },
                { libelle: 'Taux de commission (marge)', present: tauxCommission > 0 },
                { libelle: 'Forme juridique', present: !!c.forme_juridique },
                { libelle: 'Pièces légales obligatoires', present: ratioDocs >= 1 },
                { libelle: 'Date de création', present: !!c.date_creation },
                { libelle: 'Compte bancaire ou mobile money business', present: indice.score_rib > 0 },
                { libelle: 'Historique de crédit', present: remboursement.accordes > 0 },
                { libelle: 'Garanties chiffrées', present: (garanties.couverture_pct || 0) > 0 },
                { libelle: 'Ventes encaissées', present: ventesEncaissees > 0 },
                { libelle: 'Livraisons sur 3 saisons', present: livraisons.resume.saisons_actives >= 3 },
            ],
        }),
        parcelles,
        pieces_jointes: sansFichier(pieces),
        montant_cdf, taux_change: taux,
    }
}
