import { trierLots, LotStock, toTime } from './helper.stockallocation'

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

/**
 * Quantité restante des lots dont qte_restante n'a jamais été renseignée
 * (lignes antérieures au suivi par lot). On repart du stock réel agrégé
 * (Hasproducts.qte, décrémenté par chaque vente) et on le répartit selon la
 * règle FIFO : les ventes passées ont consommé les lots les plus anciens,
 * donc le stock restant se trouve dans les lots les plus récents.
 * Sans stock agrégé connu, chaque lot garde sa quantité d'entrée.
 */
export function reconstituerQteRestante(lots: { id: number, qte: number, date_entree: any }[], stockReel: number | null | undefined): Record<number, number> {
    const resultat: Record<number, number> = {}
    if (stockReel === null || stockReel === undefined || !Number.isFinite(Number(stockReel))) {
        lots.forEach(l => { resultat[l.id] = Math.max(0, Number(l.qte) || 0) })
        return resultat
    }
    let reste = Math.max(0, Number(stockReel))
    const recentsDabord = [...lots].sort((a, b) => (toTime(b.date_entree) ?? 0) - (toTime(a.date_entree) ?? 0) || b.id - a.id)
    for (const l of recentsDabord) {
        const q = Math.min(Math.max(0, Number(l.qte) || 0), reste)
        resultat[l.id] = q
        reste -= q
    }
    return resultat
}

export type StatutStock = 'rupture' | 'critique' | 'ok'

/**
 * Indicateurs de pilotage d'un produit en stock (écran Stock du POS) :
 * statut (rupture / sous le seuil critique / disponible), valorisation au
 * coût d'approvisionnement, âge du plus vieux lot, lots proches de la
 * péremption et écart entre le détail des lots et le stock agrégé.
 */
export function indicateursProduitStock({ lots, qte_disponible, qte_critique, cout_unitaire, stock_agrege, aujourdhui = new Date(), jours_alerte_peremption = 7 }: {
    lots: { qte: number, date_entree?: any, date_expiration?: any }[]
    qte_disponible: number
    qte_critique?: number | null
    cout_unitaire?: number | null
    stock_agrege?: number | null
    aujourdhui?: Date
    jours_alerte_peremption?: number
}) {
    const jour = 24 * 3600 * 1000
    const maintenant = aujourdhui.getTime()
    const seuil = Number(qte_critique) || 0
    const statut: StatutStock = qte_disponible <= 0 ? 'rupture' : seuil > 0 && qte_disponible <= seuil ? 'critique' : 'ok'
    const entrees = lots.map(l => toTime(l.date_entree)).filter((t): t is number => t !== null)
    const expirations = lots.filter(l => l.qte > 0).map(l => toTime(l.date_expiration)).filter((t): t is number => t !== null)
    const cout = Number(cout_unitaire) || 0
    return {
        statut,
        seuil_critique: seuil,
        valeur_stock: cout > 0 ? Math.round(qte_disponible * cout * 100) / 100 : null,
        age_plus_ancien_jours: entrees.length ? Math.max(0, Math.floor((maintenant - Math.min(...entrees)) / jour)) : null,
        derniere_entree: entrees.length ? new Date(Math.max(...entrees)).toISOString() : null,
        lots_perimes: expirations.filter(t => t < maintenant).length,
        lots_a_peremption_proche: expirations.filter(t => t >= maintenant && t - maintenant <= jours_alerte_peremption * jour).length,
        ecart_stock_agrege: stock_agrege === null || stock_agrege === undefined ? null : Math.round((Number(stock_agrege) - qte_disponible) * 1000) / 1000,
    }
}
