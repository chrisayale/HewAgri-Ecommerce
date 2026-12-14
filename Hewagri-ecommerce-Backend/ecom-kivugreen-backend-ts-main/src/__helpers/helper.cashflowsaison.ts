/**
 * Calculs purs (aucun accès DB) du cash flow saisonnier d'un agriculteur
 * (voir controller.depensesproduction.ts cashflow()) : revenus
 * d'approvisionnement NET (après commissions KivuGreen/coopérative, déjà
 * snapshotées - voir helper.deductionsapprovisionnement.ts) moins les
 * dépenses de production de la saison, moins les crédits membre pris sur
 * cette même saison (obligation de remboursement).
 */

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
