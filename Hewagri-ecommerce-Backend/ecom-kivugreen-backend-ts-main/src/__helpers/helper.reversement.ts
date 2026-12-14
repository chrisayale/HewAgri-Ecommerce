/**
 * Calculs/validations purs (aucun accès DB) pour le règlement KivuGreen-
 * HewAgri -> Coopérative - voir controller.reversements.ts et
 * model.reversements.ts.
 */

export const OPERATEURS_REVERSEMENT = ['M-Pesa', 'Airtel Money', 'Orange Money', 'Afrimoney', 'Banque'] as const
export type OperateurReversement = typeof OPERATEURS_REVERSEMENT[number]

export function operateurValide(operateur: string): operateur is OperateurReversement {
    return (OPERATEURS_REVERSEMENT as readonly string[]).includes(operateur)
}

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

/**
 * Règlement MANUEL : montant > 0, opérateur reconnu, numéro de transaction
 * renseigné (l'unicité elle-même est garantie par la contrainte DB + un
 * contrôle explicite côté contrôleur, pas ici - fonction pure, pas d'accès
 * DB), et capture d'écran OBLIGATOIRE (voir model.reversements.ts).
 */
export function validerReversementManuel({
    montant,
    operateur,
    numero_transaction,
    capture_ecran_presente,
}: { montant: number, operateur: string, numero_transaction?: string, capture_ecran_presente: boolean }): Decision {
    if (!montant || montant <= 0) return { autorise: false, motif_rejet: "Le montant à payer doit être supérieur à 0." }
    if (!operateurValide(operateur)) return { autorise: false, motif_rejet: `Opérateur invalide. Valeurs acceptées : ${OPERATEURS_REVERSEMENT.join(', ')}.` }
    if (!numero_transaction || !numero_transaction.trim()) return { autorise: false, motif_rejet: "Le numéro de transaction est requis." }
    if (!capture_ecran_presente) return { autorise: false, motif_rejet: "La capture d'écran du paiement est obligatoire." }
    return { autorise: true }
}

/**
 * Règlement AUTOMATIQUE (API) : exige le flag d'activation (configuré par
 * le super_admin) et un montant positif. Ne vérifie PAS la disponibilité
 * réelle du rail de paiement (géré par Services.payements au moment de
 * l'appel) - uniquement les pré-conditions connues à l'avance.
 */
export function peutLancerReversementAutomatique({
    montant,
    apiActive,
}: { montant: number, apiActive: boolean }): Decision {
    if (!apiActive) return { autorise: false, motif_rejet: "Le paiement automatique par API n'est pas activé. Utilisez le règlement manuel." }
    if (!montant || montant <= 0) return { autorise: false, motif_rejet: "Le montant à payer doit être supérieur à 0." }
    return { autorise: true }
}

export interface LigneVenteCooperative {
    prix_total: number
    montant_commission_kivugreen: number | null
    montant_net_cooperative: number | null
    currency: string
}

export interface LigneReversement {
    montant: number
    currency: string
    statut: string
}

export interface RecapitulatifDevise {
    total_ventes_encaissees: number
    total_commission_kivugreen: number
    total_net_cooperative: number
    total_deja_paye: number
    solde_restant: number
}

/**
 * Récapitulatif financier PAR coopérative (voir controller.reversements.ts
 * recapitulatif()) - un bloc par devise (CDF/USD), jamais mélangées : total
 * encaissé sur les ventes PAYÉES, commission KivuGreen retenue, net dû à la
 * coopérative, déjà reversé (reversements 'reussi' uniquement - jamais
 * 'en_attente'/'echoue'), et le solde restant qui en découle.
 */
export function calculerRecapitulatifFinancier({
    ventesPayees,
    reversements,
}: { ventesPayees: LigneVenteCooperative[], reversements: LigneReversement[] }): Record<'CDF' | 'USD', RecapitulatifDevise> {
    const init = (): RecapitulatifDevise => ({ total_ventes_encaissees: 0, total_commission_kivugreen: 0, total_net_cooperative: 0, total_deja_paye: 0, solde_restant: 0 })
    const recap: Record<'CDF' | 'USD', RecapitulatifDevise> = { CDF: init(), USD: init() }

    for (const v of ventesPayees) {
        const d = v.currency === 'USD' ? 'USD' : 'CDF'
        recap[d].total_ventes_encaissees += Number(v.prix_total) || 0
        recap[d].total_commission_kivugreen += Number(v.montant_commission_kivugreen) || 0
        recap[d].total_net_cooperative += Number(v.montant_net_cooperative) || 0
    }
    for (const r of reversements) {
        if (r.statut !== 'reussi') continue
        const d = r.currency === 'USD' ? 'USD' : 'CDF'
        recap[d].total_deja_paye += Number(r.montant) || 0
    }
    recap.CDF.solde_restant = recap.CDF.total_net_cooperative - recap.CDF.total_deja_paye
    recap.USD.solde_restant = recap.USD.total_net_cooperative - recap.USD.total_deja_paye

    return recap
}
