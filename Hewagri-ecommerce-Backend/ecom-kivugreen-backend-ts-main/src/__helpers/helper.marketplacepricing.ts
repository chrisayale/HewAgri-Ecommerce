/**
 * Calculs purs (aucun accès DB) pour la mise en ligne intelligente du stock
 * vers l'e-commerce (voir controller.stocks.ts mettreEnLigne/modifierEnLigne) :
 * prix de vente proposé automatiquement à partir du coût d'approvisionnement
 * et des commissions, puis ventilation en temps réel (commission
 * KivuGreen-HewAgri + commission coopérative + net estimé) pendant la saisie
 * du prix par l'utilisateur.
 *
 * Mêmes conventions de taux que helper.deductionsapprovisionnement.ts :
 * - commission_price (Configs) : une FRACTION (ex. 0.05 pour 5%).
 * - taux_commission_vente (Cooperatives) : un POURCENTAGE 0-100.
 */

const COMMISSIONS_MAX = 0.95 // garde-fou : jamais une somme de taux >= 1 (diviserait par <=0 ou par négatif)

/**
 * Prix proposé = le prix minimal qui, une fois les deux commissions
 * déduites, couvre exactement le coût d'approvisionnement (net = coût).
 * Point de départ neutre pour la coopérative, qu'elle reste libre
 * d'augmenter pour se dégager une marge réelle.
 */
export function calculerPrixProposeAutomatique({
    cout_unitaire,
    commission_price,
    taux_commission_vente,
}: { cout_unitaire: number, commission_price: number | null | undefined, taux_commission_vente: number | null | undefined }): number {
    const cout = Number(cout_unitaire) || 0
    const tauxKivugreen = Number(commission_price) || 0
    const tauxCoop = (Number(taux_commission_vente) || 0) / 100
    const sommeTaux = Math.min(tauxKivugreen + tauxCoop, COMMISSIONS_MAX)
    const diviseur = 1 - sommeTaux
    if (diviseur <= 0 || cout <= 0) return cout
    return parseFloat((cout / diviseur).toFixed(2))
}

export interface VentilationPrixVente {
    prix_vente: number
    taux_commission_kivugreen: number
    montant_commission_kivugreen: number
    taux_commission_cooperative: number
    montant_commission_cooperative: number
    montant_net: number
    sous_le_cout: boolean
}

/**
 * Ventilation en temps réel affichée pendant la saisie/modification du prix
 * (voir composant POS) : les DEUX commissions sont calculées sur le prix de
 * VENTE saisi (jamais sur le coût), le net estimé est ce qui reste après ces
 * deux commissions, et `sous_le_cout` alerte si ce net ne couvre même pas le
 * coût d'approvisionnement d'origine.
 */
export function calculerVentilationPrixVente({
    prix_vente,
    cout_unitaire,
    commission_price,
    taux_commission_vente,
}: { prix_vente: number, cout_unitaire: number, commission_price: number | null | undefined, taux_commission_vente: number | null | undefined }): VentilationPrixVente {
    const prix = Number(prix_vente) || 0
    const cout = Number(cout_unitaire) || 0
    const taux_commission_kivugreen = Number(commission_price) || 0
    const taux_commission_cooperative = Number(taux_commission_vente) || 0

    const montant_commission_kivugreen = prix * taux_commission_kivugreen
    const montant_commission_cooperative = prix * taux_commission_cooperative / 100
    const montant_net = prix - montant_commission_kivugreen - montant_commission_cooperative

    return {
        prix_vente: prix,
        taux_commission_kivugreen,
        montant_commission_kivugreen,
        taux_commission_cooperative,
        montant_commission_cooperative,
        montant_net,
        sous_le_cout: montant_net < cout,
    }
}

export interface DecisionMiseEnLigne {
    autorise: boolean
    motif_rejet?: string
}

/**
 * Validation de la quantité à publier - toujours <= quantité disponible en
 * stock (qte Hasproducts), jamais plus, et strictement positive.
 */
export function validerMiseEnLigne({
    qte_en_ligne,
    qte_disponible,
    prix_vente,
}: { qte_en_ligne: number, qte_disponible: number, prix_vente: number }): DecisionMiseEnLigne {
    if (!prix_vente || prix_vente <= 0) return { autorise: false, motif_rejet: "Le prix de vente doit être supérieur à 0." }
    if (!qte_en_ligne || qte_en_ligne <= 0) return { autorise: false, motif_rejet: "La quantité à publier doit être supérieure à 0." }
    if (qte_en_ligne > qte_disponible) return { autorise: false, motif_rejet: `La quantité à publier (${qte_en_ligne}) dépasse le stock disponible (${qte_disponible}).` }
    return { autorise: true }
}
