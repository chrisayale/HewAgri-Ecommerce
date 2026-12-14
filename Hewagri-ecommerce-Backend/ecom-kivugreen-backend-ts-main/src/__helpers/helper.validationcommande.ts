/**
 * Décision pure (aucun accès DB) d'acceptation/rejet d'une ligne de
 * commande, appelée depuis Services.placecommande (serives.all.ts) - évite
 * de mocker toute la chaîne de dépendances de ce fichier juste pour tester
 * cette règle.
 */
export interface ResultatLigneCommande {
    accepte: boolean
    motif?: string
}

export function validerLigneCommande({ qte, qte_disponible, qte_min_commande }: { qte: number, qte_disponible: number, qte_min_commande?: number }): ResultatLigneCommande {
    const seuil = qte_min_commande || 1
    if (qte < seuil) {
        return { accepte: false, motif: `La quantité commandée (${qte}) est inférieure à la quantité minimum autorisée pour ce produit (${seuil})` }
    }
    if (qte > qte_disponible) {
        return { accepte: false, motif: `Commande received but the commanded qte is 'gt' the current store ! STORE:::${qte_disponible} <==> QRY:::${qte}` }
    }
    return { accepte: true }
}
