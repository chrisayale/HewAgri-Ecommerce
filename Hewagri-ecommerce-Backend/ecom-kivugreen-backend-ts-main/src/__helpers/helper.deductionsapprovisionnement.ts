/**
 * Calcul pur (aucun accès DB) des déductions appliquées sur le montant brut
 * dû à l'agriculteur lors d'un approvisionnement (voir controller.stocks.ts
 * in(), qui snapshote le résultat sur Historiquesmembersstocks - jamais
 * recalculé après coup même si les taux changent ensuite) :
 * - commission KivuGreen-HewAgri : Configs.commission_price, une FRACTION
 *   (ex. 0.05 pour 5%), appliquée directement.
 * - commission coopérative : Cooperatives.taux_commission_vente, un
 *   POURCENTAGE 0-100 (ex. 12.5 pour 12.5%), divisé par 100.
 * - retenue éventuelle : montant fixe optionnel (défaut 0), ex. ajustement
 *   qualité/quantité - aucune UI de saisie côté POS pour l'instant, mais le
 *   champ existe structurellement sur le reçu.
 */
export interface DeductionsApprovisionnement {
    montant_brut: number
    taux_commission_kivugreen: number
    montant_commission_kivugreen: number
    taux_commission_cooperative: number
    montant_commission_cooperative: number
    retenue: number
    montant_net: number
}

export function calculerDeductionsApprovisionnement({ montant_brut, commission_price, taux_commission_vente, retenue }: {
    montant_brut: number,
    commission_price: number | null | undefined,
    taux_commission_vente: number | null | undefined,
    retenue?: number | null
}): DeductionsApprovisionnement {
    const brut = Number(montant_brut) || 0
    const taux_commission_kivugreen = Number(commission_price) || 0
    const taux_commission_cooperative = Number(taux_commission_vente) || 0
    const ret = Number(retenue) || 0

    const montant_commission_kivugreen = brut * taux_commission_kivugreen
    const montant_commission_cooperative = brut * taux_commission_cooperative / 100
    const montant_net = brut - montant_commission_kivugreen - montant_commission_cooperative - ret

    return {
        montant_brut: brut,
        taux_commission_kivugreen,
        montant_commission_kivugreen,
        taux_commission_cooperative,
        montant_commission_cooperative,
        retenue: ret,
        montant_net,
    }
}
