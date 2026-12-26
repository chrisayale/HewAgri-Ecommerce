/**
 * Cash Flow BANCABLE (agriculteur multi-coopératives et coopérative) -
 * DISTINCT du Cash Flow "Agricole & Coopératif" (helper.cashflowengine.ts,
 * déjà utilisé pour la vue financière générale de la coopérative). Ce
 * moteur-ci est réservé à l'analyse de CRÉDIT côté banque (scan QR, dossier
 * de crédit, impression/export PDF) : détail des dépenses de la saison par
 * poste, AUCUN double comptage encaissements/rétributions, marge
 * saisonnière et DSCR avec seuils bancaires dédiés.
 *
 * Fiabilité : les encaissements d'un agriculteur ne comptent QUE le revenu
 * net des livraisons/ventes (Historiquesmembersstocks, déjà net des
 * commissions) - jamais en plus les rétributions reçues pour ces mêmes
 * livraisons, qui ne sont que le règlement (en cash) de cette même créance
 * et créeraient un double comptage si additionnées.
 */

import { enCdf } from './helper.pilotage'
import { determinerSaison } from './helper.dossierscredit'
import { POSTES_DEPENSE, LIBELLES_POSTES_DEPENSE, posteDepenseValide, dateLivraison } from './helper.cashflowsaison'

export interface LigneSaisonniere {
    campagne?: string | null
    annee?: number | null
    date?: string | Date | null
    montant: number
}

export interface LigneDepensePoste extends LigneSaisonniere {
    poste: string
}

export interface SaisonCashFlowBancable {
    saison: string
    campagne: string | null
    annee: number | null
    encaissements_cdf: number
    decaissements_detail_cdf: Record<string, number>
    total_decaissements_cdf: number
    cash_flow_net_cdf: number
    marge_saisonniere_pct: number
}

export interface CashFlowBancableResultat {
    par_saison: SaisonCashFlowBancable[]
    total_encaissements_cdf: number
    total_decaissements_cdf: number
    cash_flow_net_cumule_cdf: number
    cash_flow_net_cumule_usd: number
    cash_flow_net_moyen_par_saison_cdf: number
    cash_flow_net_moyen_par_saison_usd: number
}

function resoudreSaison({ campagne, annee, date }: LigneSaisonniere): { campagne: string | null, annee: number | null } {
    if (campagne && annee) return { campagne, annee }
    const jour = date ? dateLivraison(date) : null
    if (jour) {
        const d = determinerSaison(jour)
        return { campagne: d.code, annee: d.annee }
    }
    return { campagne: null, annee: null }
}

function convertirEnUSD(montant_cdf: number, taux_change: number | null | undefined): number {
    const taux = Number(taux_change) || 0
    if (taux <= 0) return 0
    return parseFloat((montant_cdf / taux).toFixed(2))
}

function arrondi(n: number): number { return Math.round(n * 100) / 100 }

const RANG_SAISON: Record<string, number> = { B: 0, C: 1, A: 2 }

/**
 * `decaissementsDetailles` : UN tableau de postes {libelle, lignes} - jamais
 * un tableau plat - pour que chaque saison puisse ventiler son détail par
 * poste (dépenses de production) ou par nature (rétributions/pénalités/
 * échéances pour une coopérative) dans `decaissements_detail_cdf`.
 */
function construireMoteurBancable({
    encaissements,
    decaissementsDetailles,
    taux_change,
}: {
    encaissements: LigneSaisonniere[]
    decaissementsDetailles: { libelle: string, lignes: LigneSaisonniere[] }[]
    taux_change: number | null | undefined
}): CashFlowBancableResultat {
    const buckets = new Map<string, { campagne: string | null, annee: number | null, encaissements_cdf: number, detail: Record<string, number> }>()

    const bucketDe = (ligne: LigneSaisonniere) => {
        const { campagne, annee } = resoudreSaison(ligne)
        const cle = `${annee ?? '?'}-${campagne ?? '?'}`
        if (!buckets.has(cle)) buckets.set(cle, { campagne, annee, encaissements_cdf: 0, detail: {} })
        return buckets.get(cle)!
    }

    for (const l of encaissements) bucketDe(l).encaissements_cdf += Number(l.montant) || 0
    for (const { libelle, lignes } of decaissementsDetailles) {
        for (const l of lignes) {
            const b = bucketDe(l)
            b.detail[libelle] = (b.detail[libelle] || 0) + (Number(l.montant) || 0)
        }
    }

    const par_saison: SaisonCashFlowBancable[] = Array.from(buckets.entries())
        .map(([saison, b]) => {
            const total_decaissements_cdf = Object.values(b.detail).reduce((s, m) => s + m, 0)
            const cash_flow_net_cdf = b.encaissements_cdf - total_decaissements_cdf
            const marge_saisonniere_pct = b.encaissements_cdf > 0 ? arrondi((cash_flow_net_cdf / b.encaissements_cdf) * 100) : 0
            return {
                saison, campagne: b.campagne, annee: b.annee,
                encaissements_cdf: b.encaissements_cdf,
                decaissements_detail_cdf: b.detail,
                total_decaissements_cdf,
                cash_flow_net_cdf,
                marge_saisonniere_pct,
            }
        })
        // Ordre chronologique d'une année agricole : B (févr.-juin), C (juil.-août),
        // puis A (sept.-janv., étiquetée avec son année de début) - pas l'ordre alphabétique.
        .sort((a, b) => (a.annee ?? 0) - (b.annee ?? 0) || (RANG_SAISON[String(a.campagne)] ?? 9) - (RANG_SAISON[String(b.campagne)] ?? 9))

    const total_encaissements_cdf = par_saison.reduce((s, p) => s + p.encaissements_cdf, 0)
    const total_decaissements_cdf = par_saison.reduce((s, p) => s + p.total_decaissements_cdf, 0)
    const cash_flow_net_cumule_cdf = total_encaissements_cdf - total_decaissements_cdf
    const cash_flow_net_moyen_par_saison_cdf = par_saison.length > 0 ? arrondi(cash_flow_net_cumule_cdf / par_saison.length) : 0

    return {
        par_saison,
        total_encaissements_cdf,
        total_decaissements_cdf,
        cash_flow_net_cumule_cdf,
        cash_flow_net_cumule_usd: convertirEnUSD(cash_flow_net_cumule_cdf, taux_change),
        cash_flow_net_moyen_par_saison_cdf,
        cash_flow_net_moyen_par_saison_usd: convertirEnUSD(cash_flow_net_moyen_par_saison_cdf, taux_change),
    }
}

/**
 * Cash Flow BANCABLE agriculteur, agrégé sur TOUTES ses coopératives.
 * Encaissements = UNIQUEMENT le revenu net des livraisons/ventes
 * (jamais + rétributions, voir note de fiabilité en tête de fichier).
 * Décaissements = dépenses de production détaillées PAR POSTE + échéances
 * des crédits membre actifs.
 */
export function calculerCashFlowBancableMembre({
    revenus_approvisionnement,
    depenses_production,
    echeances_credits,
    taux_change,
}: {
    revenus_approvisionnement: LigneSaisonniere[]
    depenses_production: LigneDepensePoste[]
    echeances_credits: LigneSaisonniere[]
    taux_change: number | null | undefined
}): CashFlowBancableResultat {
    const depensesParPoste: Record<string, LigneSaisonniere[]> = {}
    for (const poste of POSTES_DEPENSE) depensesParPoste[poste] = []
    for (const d of depenses_production) {
        const poste = posteDepenseValide(d.poste) ? d.poste : 'autres_charges'
        depensesParPoste[poste].push(d)
    }

    return construireMoteurBancable({
        encaissements: revenus_approvisionnement,
        decaissementsDetailles: [
            ...POSTES_DEPENSE.map(poste => ({ libelle: LIBELLES_POSTES_DEPENSE[poste], lignes: depensesParPoste[poste] })),
            { libelle: 'Échéances crédits actifs', lignes: echeances_credits },
        ],
        taux_change,
    })
}

/**
 * Cash Flow BANCABLE coopérative : encaissements = ventes nettes +
 * adhésions ; décaissements détaillés = rétributions versées, pénalités
 * qualité/quantité, échéances des crédits coopérative actifs.
 */
export function calculerCashFlowBancableCooperative({
    ventes_nettes,
    adhesions,
    retributions_versees,
    penalites,
    echeances_credits,
    taux_change,
}: {
    ventes_nettes: LigneSaisonniere[]
    adhesions: LigneSaisonniere[]
    retributions_versees: LigneSaisonniere[]
    penalites: LigneSaisonniere[]
    echeances_credits: LigneSaisonniere[]
    taux_change: number | null | undefined
}): CashFlowBancableResultat {
    return construireMoteurBancable({
        encaissements: [...ventes_nettes, ...adhesions],
        decaissementsDetailles: [
            { libelle: 'Rétributions versées aux membres', lignes: retributions_versees },
            { libelle: 'Pénalités qualité/quantité', lignes: penalites },
            { libelle: 'Échéances crédits actifs', lignes: echeances_credits },
        ],
        taux_change,
    })
}

export interface ResultatDSCRBancable {
    dscr: number
    niveau: 'solide' | 'modere' | 'tendu'
    echeance_par_saison_cdf: number
}

// Approximation documentée : 3 saisons agricoles (A/B/C) par an => ~4 mois/saison.
const MOIS_PAR_SAISON = 4

/**
 * DSCR bancable = Cash Flow Net MOYEN par saison / Échéance du crédit
 * demandé (le montant demandé réparti sur le nombre de saisons couvertes
 * par sa période de remboursement, en mois). Seuils bancaires : >=1.5
 * solide, >=1.1 modéré, en dessous tendu.
 */
export function calculerDSCRBancable({
    cash_flow_net_moyen_par_saison,
    montant_credit_demande,
    periode_remboursement_mois,
}: { cash_flow_net_moyen_par_saison: number, montant_credit_demande: number, periode_remboursement_mois: number }): ResultatDSCRBancable {
    if (!montant_credit_demande || montant_credit_demande <= 0 || !periode_remboursement_mois || periode_remboursement_mois <= 0) {
        return { dscr: 0, niveau: 'tendu', echeance_par_saison_cdf: 0 }
    }
    const nombreSaisons = Math.max(1, periode_remboursement_mois / MOIS_PAR_SAISON)
    const echeance_par_saison_cdf = arrondi(montant_credit_demande / nombreSaisons)
    const dscr = echeance_par_saison_cdf > 0 ? arrondi(Math.max(Number(cash_flow_net_moyen_par_saison) || 0, 0) / echeance_par_saison_cdf) : 0
    const niveau = dscr >= 1.5 ? 'solide' : dscr >= 1.1 ? 'modere' : 'tendu'
    return { dscr, niveau, echeance_par_saison_cdf }
}

/** Taux utilisé si la configuration n'en donne pas : un crédit en USD ne doit jamais disparaître du calcul. */
const TAUX_PAR_DEFAUT = 2800

/** Montant d'un crédit en CDF. Le cash flow est en CDF, alors qu'un crédit peut être en USD. */
export const montantCreditCdf = (credit: { montant?: any, currency?: any }, taux_change: number | null | undefined): number =>
    enCdf(credit.montant, credit.currency, Number(taux_change) > 0 ? Number(taux_change) : TAUX_PAR_DEFAUT)

/** Même jour, `mois` mois plus tard (dernier jour du mois si ce jour n'existe pas). */
function moisApres(depart: Date, mois: number): Date {
    const d = new Date(depart)
    d.setUTCDate(1)
    d.setUTCMonth(d.getUTCMonth() + mois)
    const dernierJour = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
    d.setUTCDate(Math.min(depart.getUTCDate(), dernierJour))
    return d
}

/**
 * Échéancier estimé, en CDF : le capital en parts égales, une par mois, à partir
 * du mois qui suit la validation. Aucun échéancier ni remboursement partiel n'est
 * enregistré, et les intérêts ne sont pas connus. Sans durée ou sans date, le
 * crédit reste en une seule fois sur sa saison.
 */
function echeancierCredit(credit: any, taux_change: number | null | undefined): { date: Date | null, ligne: LigneSaisonniere }[] {
    const montant = montantCreditCdf(credit, taux_change)
    const mois = Math.floor(Number(credit.periode_remboursement) || 0)
    const source = credit.date_validation || credit.createdAt
    const depart = source ? new Date(source) : null
    if (mois <= 0 || !depart || Number.isNaN(depart.getTime())) {
        return [{ date: null, ligne: { campagne: credit.campagne, annee: credit.annee, date: credit.createdAt, montant } }]
    }
    const part = arrondi(montant / mois)
    return Array.from({ length: mois }, (_, i) => {
        const date = moisApres(depart, i + 1)
        const saison = determinerSaison(date)
        return { date, ligne: { campagne: saison.code, annee: saison.annee, date, montant: i === mois - 1 ? arrondi(montant - part * (mois - 1)) : part } }
    })
}

/** Échéances des crédits actifs déjà arrivées à terme : elles se comparent aux encaissements déjà reçus. */
export const echeancesCreditsEnCdf = (credits: any[], taux_change: number | null | undefined, maintenant: Date = new Date()): LigneSaisonniere[] =>
    credits.flatMap((c) => echeancierCredit(c, taux_change)).filter((e) => !e.date || e.date <= maintenant).map((e) => e.ligne)

export interface CreditsEnDefaut {
    nombre: number
    montant_cdf: number
    credits: { montant: number, currency: string, date_validation: string | Date | null, date_echeance: string | Date | null }[]
}

/**
 * Crédits validés marqués « en défaut ». Signalés à part, jamais dans le cash flow :
 * le montant est celui emprunté, car la part déjà remboursée n'est pas enregistrée.
 */
export function creditsEnDefaut(credits: any[], taux_change: number | null | undefined): CreditsEnDefaut {
    const defauts = credits.filter((c) => c.status === 1 && c.statut_remboursement === 'defaut')
    return {
        nombre: defauts.length,
        montant_cdf: arrondi(defauts.reduce((s, c) => s + montantCreditCdf(c, taux_change), 0)),
        credits: defauts.map((c) => ({
            montant: Number(c.montant) || 0, currency: String(c.currency || 'CDF').toUpperCase(),
            date_validation: c.date_validation ?? null, date_echeance: c.date_echeance ?? null,
        })),
    }
}

export interface DetteCredits {
    total_cdf: number
    echu_cdf: number
    a_venir_cdf: number
    prochaine_echeance_cdf: number
    derniere_echeance: Date | null
}

/** Dette complète des crédits actifs : la part à venir n'est pas dans le cash flow, elle doit rester visible. */
export function detteCreditsEnCdf(credits: any[], taux_change: number | null | undefined, maintenant: Date = new Date()): DetteCredits {
    const plans = credits.map((c) => echeancierCredit(c, taux_change))
    const aVenir = plans.map((p) => p.filter((e) => e.date && e.date > maintenant))
    const somme = (l: { ligne: LigneSaisonniere }[]) => arrondi(l.reduce((s, e) => s + e.ligne.montant, 0))
    const total_cdf = somme(plans.flat())
    const a_venir_cdf = somme(aVenir.flat())
    const dates = plans.flat().flatMap((e) => (e.date ? [e.date.getTime()] : []))
    return {
        total_cdf,
        echu_cdf: arrondi(total_cdf - a_venir_cdf),
        a_venir_cdf,
        prochaine_echeance_cdf: somme(aVenir.flatMap((p) => p.slice(0, 1))),
        derniere_echeance: dates.length ? new Date(Math.max(...dates)) : null,
    }
}
