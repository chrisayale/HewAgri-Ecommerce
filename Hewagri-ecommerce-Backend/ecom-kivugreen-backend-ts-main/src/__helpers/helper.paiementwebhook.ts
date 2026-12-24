/**
 * Décision pure (aucun accès DB) pour le webhook/callback FlexPay - voir
 * controller.payements.ts webhookFlexPay().
 */

/** Paiements.status : UNE seule convention (modèle, administration, factures). */
export const STATUT_PAIEMENT = { EN_ATTENTE: 0, PAYE: 1, ECHOUE: 2 } as const

/** Un paiement déjà payé n'est jamais retraité ; un échec peut encore être confirmé par FlexPay. */
export function doitTraiterPaiementConfirme({ status_actuel }: { status_actuel: number | null | undefined }): boolean {
    return Number(status_actuel) !== STATUT_PAIEMENT.PAYE
}

/** FlexPay : '1' = refusé ou expiré. Tout autre statut ('2', absent…) reste en attente. */
export function paiementEstEchoue({ statut_transaction }: { statut_transaction: string | number | null | undefined }): boolean {
    return statut_transaction === '1' || statut_transaction === 1
}

/** FlexPay renvoie le statut de transaction en chaîne ou nombre - '0' = succès. */
export function paiementEstConfirme({ statut_transaction }: { statut_transaction: string | number | null | undefined }): boolean {
    return statut_transaction === '0' || statut_transaction === 0
}
