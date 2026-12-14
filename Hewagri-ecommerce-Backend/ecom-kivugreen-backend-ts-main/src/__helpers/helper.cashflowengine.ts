/**
 * Moteur de calcul du Cash Flow (agriculteur multi-coopératives et
 * coopérative) - calculs purs (aucun accès DB), ventilés PAR SAISON (même
 * convention que helper.dossierscredit.ts determinerSaison/agregerSaisons*),
 * en CDF (devise principale) avec conversion USD via le taux global. Voir
 * controller.dossierscredit.ts et controller.banks.ts scanQr() pour
 * l'agrégation des données brutes en amont.
 *
 * Distinct de helper.cashflowsaison.ts (calcul simple mono-coopérative déjà
 * utilisé par controller.depensesproduction.ts) : ce moteur agrège
 * PLUSIEURS sources (rétributions, pénalités, adhésions, échéances crédits
 * actifs) et ajoute DSCR/capacité de remboursement.
 */

import { determinerSaison } from './helper.dossierscredit'

export interface LigneSaisonniere {
    campagne?: string | null
    annee?: number | null
    date?: string | Date | null
    montant: number
}

export interface SaisonCashFlow {
    saison: string
    campagne: string | null
    annee: number | null
    encaissements_cdf: number
    decaissements_cdf: number
    cash_flow_net_cdf: number
}

export interface CashFlowResultat {
    par_saison: SaisonCashFlow[]
    total_encaissements_cdf: number
    total_decaissements_cdf: number
    cash_flow_net_cdf: number
    cash_flow_net_usd: number
    capacite_remboursement_estimee_cdf: number
    capacite_remboursement_estimee_usd: number
}

/** Résout {campagne, annee} d'une ligne : champs explicites prioritaires, sinon dérivés de `date`. */
function resoudreSaison({ campagne, annee, date }: LigneSaisonniere): { campagne: string | null, annee: number | null } {
    if (campagne && annee) return { campagne, annee }
    if (date) {
        const d = determinerSaison(new Date(date))
        return { campagne: d.code, annee: d.annee }
    }
    return { campagne: null, annee: null }
}

function convertirEnUSD(montant_cdf: number, taux_change: number | null | undefined): number {
    const taux = Number(taux_change) || 0
    if (taux <= 0) return 0
    return parseFloat((montant_cdf / taux).toFixed(2))
}

function construireMoteur({
    encaissements,
    decaissements,
    taux_change,
}: { encaissements: LigneSaisonniere[], decaissements: LigneSaisonniere[], taux_change: number | null | undefined }): CashFlowResultat {
    const buckets = new Map<string, SaisonCashFlow>()

    const bucketDe = (ligne: LigneSaisonniere): SaisonCashFlow => {
        const { campagne, annee } = resoudreSaison(ligne)
        const cle = `${annee ?? '?'}-${campagne ?? '?'}`
        if (!buckets.has(cle)) {
            buckets.set(cle, { saison: cle, campagne, annee, encaissements_cdf: 0, decaissements_cdf: 0, cash_flow_net_cdf: 0 })
        }
        return buckets.get(cle) as SaisonCashFlow
    }

    for (const l of encaissements) bucketDe(l).encaissements_cdf += Number(l.montant) || 0
    for (const l of decaissements) bucketDe(l).decaissements_cdf += Number(l.montant) || 0

    const par_saison = Array.from(buckets.values())
        .map(b => ({ ...b, cash_flow_net_cdf: b.encaissements_cdf - b.decaissements_cdf }))
        .sort((a, b) => (a.annee ?? 0) - (b.annee ?? 0) || String(a.campagne).localeCompare(String(b.campagne)))

    const total_encaissements_cdf = par_saison.reduce((s, b) => s + b.encaissements_cdf, 0)
    const total_decaissements_cdf = par_saison.reduce((s, b) => s + b.decaissements_cdf, 0)
    const cash_flow_net_cdf = total_encaissements_cdf - total_decaissements_cdf
    const capacite_remboursement_estimee_cdf = Math.max(cash_flow_net_cdf, 0)

    return {
        par_saison,
        total_encaissements_cdf,
        total_decaissements_cdf,
        cash_flow_net_cdf,
        cash_flow_net_usd: convertirEnUSD(cash_flow_net_cdf, taux_change),
        capacite_remboursement_estimee_cdf,
        capacite_remboursement_estimee_usd: convertirEnUSD(capacite_remboursement_estimee_cdf, taux_change),
    }
}

/**
 * Cash flow AGRICULTEUR, agrégé sur l'ENSEMBLE des coopératives dont il est
 * membre : encaissements = revenus nets d'approvisionnement/ventes
 * (Historiquesmembersstocks, déjà net des commissions) + rétributions
 * reçues (Retributions.statut='reussi') ; décaissements = dépenses de
 * production + échéances des crédits membre actifs.
 */
export function calculerCashFlowMembre({
    revenus_approvisionnement,
    retributions,
    depenses_production,
    echeances_credits,
    taux_change,
}: {
    revenus_approvisionnement: LigneSaisonniere[]
    retributions: LigneSaisonniere[]
    depenses_production: LigneSaisonniere[]
    echeances_credits: LigneSaisonniere[]
    taux_change: number | null | undefined
}): CashFlowResultat {
    return construireMoteur({
        encaissements: [...revenus_approvisionnement, ...retributions],
        decaissements: [...depenses_production, ...echeances_credits],
        taux_change,
    })
}

/**
 * Cash flow COOPÉRATIVE : encaissements = ventes nettes (part coopérative
 * déjà nette de la commission KivuGreen) + adhésions ; décaissements =
 * rétributions versées aux membres + pénalités qualité/quantité + échéances
 * des crédits coopérative actifs.
 */
export function calculerCashFlowCooperative({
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
}): CashFlowResultat {
    return construireMoteur({
        encaissements: [...ventes_nettes, ...adhesions],
        decaissements: [...retributions_versees, ...penalites, ...echeances_credits],
        taux_change,
    })
}

export interface ResultatDSCR {
    dscr: number
    capacite_couverture: 'suffisante' | 'limite' | 'insuffisante'
}

/**
 * DSCR = cash flow net disponible / montant du crédit DEMANDÉ (comparaison
 * sur la saison, pas une mensualité - cohérent avec le cycle agricole
 * saisonnier déjà utilisé ailleurs dans cette plateforme, voir
 * model.credits.ts periode_remboursement). Seuils indicatifs : >=1.2
 * suffisante, >=0.8 limite, en dessous insuffisante.
 */
export function calculerDSCR({
    cash_flow_disponible,
    montant_credit_demande,
}: { cash_flow_disponible: number, montant_credit_demande: number }): ResultatDSCR {
    if (!montant_credit_demande || montant_credit_demande <= 0) return { dscr: 0, capacite_couverture: 'insuffisante' }
    const dscr = Math.max(Number(cash_flow_disponible) || 0, 0) / montant_credit_demande
    const capacite_couverture = dscr >= 1.2 ? 'suffisante' : dscr >= 0.8 ? 'limite' : 'insuffisante'
    return { dscr: parseFloat(dscr.toFixed(2)), capacite_couverture }
}
