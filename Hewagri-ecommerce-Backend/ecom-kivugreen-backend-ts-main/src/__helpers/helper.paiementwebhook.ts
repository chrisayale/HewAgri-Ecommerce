/**
 * Décision pure (aucun accès DB) pour le webhook/callback FlexPay - voir
 * controller.payements.ts webhookFlexPay(). Même convention de statut que
 * Services.payements.check() : 2 = paiement confirmé avec succès (déjà
 * traité, jamais retraité) ; 0 = initié/en attente.
 */
export function doitTraiterPaiementConfirme({ status_actuel }: { status_actuel: number | null | undefined }): boolean {
    return status_actuel !== 2
}

/** FlexPay renvoie le statut de transaction en chaîne ou nombre - '0' = succès. */
export function paiementEstConfirme({ statut_transaction }: { statut_transaction: string | number | null | undefined }): boolean {
    return statut_transaction === '0' || statut_transaction === 0
}
