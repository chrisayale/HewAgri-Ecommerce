/**
 * Calcul pur (aucun accès DB) du snapshot de commission coopérative sur une
 * ligne de vente - appelé depuis Services.placecommande (serives.all.ts) au
 * moment de la création de la commande. Le taux est TOUJOURS celui fourni en
 * entrée (lu depuis Cooperatives.taux_commission_vente juste avant l'appel) -
 * jamais recalculé après coup, même si le taux de la coopérative change
 * ensuite (voir model.commandes.ts taux_commission_applique).
 */
export interface SnapshotCommission {
    taux_commission_applique: number
    montant_brut_producteur: number
    montant_commission_cooperative: number
    montant_net_producteur: number
}

export function calculerCommissionVente({ prix_unitaire, qte, taux_commission_vente }: { prix_unitaire: number, qte: number, taux_commission_vente: number | null | undefined }): SnapshotCommission {
    const taux_commission_applique = Number(taux_commission_vente) || 0
    const montant_brut_producteur = Number(prix_unitaire) * Number(qte)
    const montant_commission_cooperative = montant_brut_producteur * taux_commission_applique / 100
    const montant_net_producteur = montant_brut_producteur - montant_commission_cooperative
    return { taux_commission_applique, montant_brut_producteur, montant_commission_cooperative, montant_net_producteur }
}

export interface SnapshotCommissionKivugreen {
    taux_commission_kivugreen_applique: number
    montant_commission_kivugreen: number
    montant_net_cooperative: number
}

/**
 * Ventilation du paiement CLIENT confirmé (voir Services.placecommande,
 * serives.all.ts) : la commission KivuGreen-HewAgri (Configs.commission_price,
 * une FRACTION ex. 0.05) est prélevée sur le prix TOTAL payé par le client
 * (prix_total, déjà en incluant la marge producteur+plateforme) - le reste
 * est le montant NET dû à la coopérative, que celle-ci répartit ENSUITE en
 * interne avec son producteur (voir calculerCommissionVente ci-dessus, un
 * axe totalement distinct). Snapshotée à la vente, jamais recalculée après
 * coup même si le taux change (voir model.commandes.ts
 * montant_commission_kivugreen/montant_net_cooperative).
 */
export function calculerCommissionKivugreen({ prix_total, commission_price }: { prix_total: number, commission_price: number | null | undefined }): SnapshotCommissionKivugreen {
    const taux_commission_kivugreen_applique = Number(commission_price) || 0
    const montant_commission_kivugreen = Number(prix_total) * taux_commission_kivugreen_applique
    const montant_net_cooperative = Number(prix_total) - montant_commission_kivugreen
    return { taux_commission_kivugreen_applique, montant_commission_kivugreen, montant_net_cooperative }
}
