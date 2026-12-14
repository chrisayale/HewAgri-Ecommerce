/**
 * Calculs/validations purs (aucun accès DB) pour les frais de transfert
 * coopérative -> entrepôt KivuGreen - voir model.fraistransferts.ts et
 * controller.fraistransfert.ts.
 */

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

/** Un montant de transfert est toujours en CDF, 0 accepté (coopérative proche de l'entrepôt), jamais négatif. */
export function validerFraisTransfert({ montant_cdf }: { montant_cdf: number }): Decision {
    if (montant_cdf === undefined || montant_cdf === null || isNaN(montant_cdf)) {
        return { autorise: false, motif_rejet: "Le montant des frais de transfert est requis." }
    }
    if (montant_cdf < 0) return { autorise: false, motif_rejet: "Le montant des frais de transfert ne peut pas être négatif." }
    return { autorise: true }
}

/**
 * Prix e-commerce = Prix coopérative (prix_plus_commission) + Frais de
 * transfert jusqu'à l'entrepôt (par unité de mesure principale du produit).
 */
export function calculerPrixEcommerce({
    prix_cooperative,
    frais_transfert,
}: { prix_cooperative: number, frais_transfert: number | null | undefined }): number {
    return (Number(prix_cooperative) || 0) + (Number(frais_transfert) || 0)
}

/** Un produit est "configuré" dès qu'une ligne de frais de transfert existe pour (coopérative, produit) - même à 0. */
export function estConfigure({ ligneExistante }: { ligneExistante: boolean }): boolean {
    return ligneExistante
}
