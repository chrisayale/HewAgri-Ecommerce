/**
 * Calculs purs (aucun accès DB) du cash flow saisonnier d'un agriculteur
 * (voir controller.depensesproduction.ts cashflow()) : revenus
 * d'approvisionnement NET (après commissions KivuGreen/coopérative, déjà
 * snapshotées - voir helper.deductionsapprovisionnement.ts) moins les
 * dépenses de production de la saison, moins les crédits membre pris sur
 * cette même saison (obligation de remboursement).
 */

import { determinerSaison, lireDateProduction } from './helper.dossierscredit'

export const POSTES_DEPENSE = [
    'semences_plants',
    'preparation_sol',
    'engrais_amendements',
    'protection_phytosanitaire',
    'main_oeuvre',
    'irrigation_eau',
    'recolte_transport_conditionnement',
    'autres_charges',
] as const

export type PosteDepense = typeof POSTES_DEPENSE[number]

export const LIBELLES_POSTES_DEPENSE: Record<PosteDepense, string> = {
    semences_plants: 'Semences / plants',
    preparation_sol: 'Préparation du sol / labour',
    engrais_amendements: 'Engrais / amendements',
    protection_phytosanitaire: 'Protection phytosanitaire',
    main_oeuvre: "Main-d'œuvre",
    irrigation_eau: 'Irrigation / eau',
    recolte_transport_conditionnement: 'Récolte / transport / conditionnement',
    autres_charges: 'Autres charges',
}

export function posteDepenseValide(poste: string): poste is PosteDepense {
    return (POSTES_DEPENSE as readonly string[]).includes(poste)
}

export interface LigneRevenuApprovisionnement {
    montant_cdf?: number | null
    montant_commission_kivugreen?: number | null
    montant_commission_cooperative?: number | null
}

export interface LigneDepense {
    poste: string
    montant: number
}

export interface LigneCredit {
    montant: number
}

export interface CashFlowSaison {
    total_revenus_net: number
    total_depenses: number
    depenses_par_poste: Record<string, number>
    total_credits_saison: number
    cash_flow_net: number
}

/**
 * Seuls les crédits VALIDÉS (status 1) sont une obligation de remboursement
 * imputable au cash flow. En attente (0) / en examen (2) sont signalés à
 * part (pas encore obtenus) ; un crédit rejeté (3) n'engage rien.
 */
export interface LigneCreditStatut { montant: number, status?: number | null }

export interface RepartitionCreditsSaison {
    engages: LigneCreditStatut[]
    nb_engages: number
    total_engages: number
    nb_en_cours: number
    total_en_cours: number
    nb_rejetes: number
}

export function repartirCreditsSaison(credits: LigneCreditStatut[]): RepartitionCreditsSaison {
    const engages = credits.filter(c => Number(c.status) === 1)
    const enCours = credits.filter(c => [0, 2].includes(Number(c.status ?? 0)))
    const somme = (l: LigneCreditStatut[]) => l.reduce((s, c) => s + (Number(c.montant) || 0), 0)
    return {
        engages,
        nb_engages: engages.length,
        total_engages: somme(engages),
        nb_en_cours: enCours.length,
        total_en_cours: somme(enCours),
        nb_rejetes: credits.filter(c => Number(c.status) === 3).length,
    }
}

/**
 * État des livraisons de la saison : une livraison n'a de valeur (revenu)
 * qu'une fois valorisée après contrôle qualité (montant_cdf renseigné).
 * Les livraisons encore en contrôle sont comptées à part pour expliquer un
 * revenu à 0 au lieu de le laisser passer pour une absence d'activité.
 */
export interface LigneLivraisonSaison extends LigneRevenuApprovisionnement {
    qte?: number | null
    equival_kgs?: number | null
    statut_validation_kivugreen?: string | null
}

export interface ResumeLivraisonsSaison {
    nb_livraisons: number
    nb_valorisees: number
    nb_en_attente: number
    kg_livres: number
    kg_en_attente: number
}

export function resumerLivraisonsSaison(livraisons: LigneLivraisonSaison[]): ResumeLivraisonsSaison {
    const kg = (l: LigneLivraisonSaison) => (Number(l.qte) || 0) * (Number(l.equival_kgs) || 1)
    const valorisee = (l: LigneLivraisonSaison) => Number(l.montant_cdf) > 0
    const enAttente = livraisons.filter(l => !valorisee(l))
    return {
        nb_livraisons: livraisons.length,
        nb_valorisees: livraisons.length - enAttente.length,
        nb_en_attente: enAttente.length,
        kg_livres: livraisons.reduce((s, l) => s + kg(l), 0),
        kg_en_attente: enAttente.reduce((s, l) => s + kg(l), 0),
    }
}

/**
 * Saison d'une livraison : celle de son lot de stock si elle est renseignée,
 * sinon déduite de la date de livraison (date_production 'JJ-MM-AAAA' du POS
 * ou 'AAAA-MM-JJ', repli createdAt) avec la convention A/B/C de determinerSaison. Sans ce repli,
 * une livraison sur un lot sans saison n'apparaît dans AUCUNE saison.
 */
export interface LivraisonSaisonSource {
    date_production?: string | null
    createdAt?: string | Date | null
    stock_campagne?: string | null
    stock_annee?: number | null
}

/**
 * Date de livraison au jour près : date_production ('JJ-MM-AAAA', 'JJ/MM/AAAA'
 * ou 'AAAA-MM-JJ', voir lireDateProduction), repli createdAt. Le jour calendaire
 * est repris en heure locale pour que determinerSaison (getMonth) ne bascule
 * pas de saison selon le fuseau du serveur (le 01-02 reste en février).
 */
export function dateLivraison(date_production: any, repli?: any): Date | null {
    const lue = lireDateProduction(date_production)
    if (lue) {
        // Date seule (lue à minuit UTC) : on garde son jour calendaire.
        return /T|\d:\d/.test(String(date_production)) ? lue : new Date(lue.getUTCFullYear(), lue.getUTCMonth(), lue.getUTCDate())
    }
    if (repli == null || repli === '') return null
    const d = repli instanceof Date ? repli : new Date(repli)
    return isNaN(d.getTime()) ? null : d
}

export function saisonDeLivraison(l: LivraisonSaisonSource): { campagne: string, annee: number } | null {
    if (l.stock_campagne && l.stock_annee) return { campagne: l.stock_campagne, annee: Number(l.stock_annee) }
    const date = dateLivraison(l.date_production, l.createdAt)
    if (!date) return null
    const { code, annee } = determinerSaison(date)
    // Lot avec année mais sans campagne (ou l'inverse) : on garde la partie connue.
    return { campagne: l.stock_campagne || code, annee: l.stock_annee ? Number(l.stock_annee) : annee }
}

export function livraisonDansSaison(l: LivraisonSaisonSource, campagne: string | undefined, annee: number): boolean {
    const s = saisonDeLivraison(l)
    if (!s) return false
    return s.annee === annee && (!campagne || s.campagne === campagne)
}

export function calculerCashFlowSaison({
    revenus,
    depenses,
    credits,
}: { revenus: LigneRevenuApprovisionnement[], depenses: LigneDepense[], credits: LigneCredit[] }): CashFlowSaison {
    const total_revenus_net = revenus.reduce((s, r) => {
        const brut = Number(r.montant_cdf) || 0
        const kivugreen = Number(r.montant_commission_kivugreen) || 0
        const coop = Number(r.montant_commission_cooperative) || 0
        return s + (brut - kivugreen - coop)
    }, 0)

    const depenses_par_poste: Record<string, number> = {}
    for (const poste of POSTES_DEPENSE) depenses_par_poste[poste] = 0
    for (const d of depenses) {
        const poste = posteDepenseValide(d.poste) ? d.poste : 'autres_charges'
        depenses_par_poste[poste] = (depenses_par_poste[poste] || 0) + (Number(d.montant) || 0)
    }
    const total_depenses = Object.values(depenses_par_poste).reduce((s, m) => s + m, 0)

    const total_credits_saison = credits.reduce((s, c) => s + (Number(c.montant) || 0), 0)

    return {
        total_revenus_net,
        total_depenses,
        depenses_par_poste,
        total_credits_saison,
        cash_flow_net: total_revenus_net - total_depenses - total_credits_saison,
    }
}
