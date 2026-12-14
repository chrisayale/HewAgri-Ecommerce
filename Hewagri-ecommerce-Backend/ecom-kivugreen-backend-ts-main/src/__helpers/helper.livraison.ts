/**
 * Calculs/transitions purs (aucun accès DB) pour la livraison finale au
 * client - voir model.livraisons.ts et controller.livraisons.ts.
 */

export const MODES_LIVRAISON = ['entrepot', 'proximite', 'domicile'] as const
export type ModeLivraison = typeof MODES_LIVRAISON[number]

export function modeLivraisonValide(mode: string): mode is ModeLivraison {
    return (MODES_LIVRAISON as readonly string[]).includes(mode)
}

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

/**
 * Prix de livraison effectif : priorité au prix SAISI explicitement (ex. au
 * checkout, pour une adresse particulière), sinon le prix CONFIGURÉ par
 * défaut pour ce mode (voir Configs.prix_livraison_*).
 */
export function resoudrePrixLivraison({
    prix_saisi,
    prix_configure,
}: { prix_saisi?: number | null, prix_configure?: number | null }): number {
    if (prix_saisi !== undefined && prix_saisi !== null && prix_saisi >= 0) return prix_saisi
    return Number(prix_configure) || 0
}

/** Remise (scan QR/code) : uniquement depuis 'en_attente', et le code doit correspondre. */
export function peutConfirmerRemise({
    statut,
    code_saisi,
    code_attendu,
}: { statut: string, code_saisi: string, code_attendu: string }): Decision {
    if (statut !== 'en_attente') return { autorise: false, motif_rejet: `Transition invalide : la livraison est déjà au statut "${statut}".` }
    if (!code_saisi || code_saisi !== code_attendu) return { autorise: false, motif_rejet: "Code de remise invalide." }
    return { autorise: true }
}

/** Ouverture : uniquement après la remise, même contrôle du code (anti-fraude tiers). */
export function peutConfirmerOuverture({
    statut,
    code_saisi,
    code_attendu,
}: { statut: string, code_saisi: string, code_attendu: string }): Decision {
    if (statut !== 'remise') return { autorise: false, motif_rejet: `Transition invalide : la livraison doit d'abord être remise (statut actuel : "${statut}").` }
    if (!code_saisi || code_saisi !== code_attendu) return { autorise: false, motif_rejet: "Code de remise invalide." }
    return { autorise: true }
}
