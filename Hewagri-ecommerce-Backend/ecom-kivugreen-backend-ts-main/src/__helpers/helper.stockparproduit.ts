import { trierLots, LotStock } from './helper.stockallocation'

/**
 * Regroupement du stock PAR PRODUIT (voir controller.stocks.ts parProduit())
 * pour l'écran de gestion des stocks du POS : quantité totale disponible,
 * méthode active (FIFO/FEFO), lot prioritaire à sortir, détail des lots.
 * Fonction pure (aucun accès DB) - l'appelant fournit les lots déjà joints
 * (Historiquesmembersstocks + Stocks).
 */

export interface LotProduit extends LotStock {
    campagne?: string | null
    annee?: number | null
}

export interface ProduitRegroupe {
    id_produit: number
    qte_totale_disponible: number
    qte_totale_disponible_kg: number
    methode: 'FIFO' | 'FEFO'
    lot_prioritaire: LotProduit | null
    lots: LotProduit[]
}

export function regrouperLotsParProduit({
    id_produit,
    lots,
    methode,
    equival_kgs,
}: { id_produit: number, lots: LotProduit[], methode: 'FIFO' | 'FEFO', equival_kgs: number | null | undefined }): ProduitRegroupe {
    const lotsDisponibles = lots.filter(l => l.qte > 0)
    const lotsTries = trierLots(lotsDisponibles, methode) as LotProduit[]
    const qte_totale_disponible = lotsDisponibles.reduce((s, l) => s + l.qte, 0)
    const facteurKg = Number(equival_kgs) || 0

    return {
        id_produit,
        qte_totale_disponible,
        qte_totale_disponible_kg: parseFloat((qte_totale_disponible * facteurKg).toFixed(3)),
        methode,
        lot_prioritaire: lotsTries[0] || null,
        lots: lotsTries,
    }
}
