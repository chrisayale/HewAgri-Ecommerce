/**
 * Application de la méthode de gestion de stock (FIFO/FEFO, voir
 * model.produits.ts methode_gestion_stock) au tri et à l'allocation de
 * plusieurs lots de stock d'un même produit (plusieurs lignes Hasproducts,
 * issues de Stocks/livraisons différentes) lors d'une sortie.
 *
 * Fonctions pures (aucun accès DB) - le lot est décrit par le strict
 * minimum nécessaire pour trier/allouer ; l'appelant fournit la vraie
 * donnée (ex. Hasproducts + Stocks jointes).
 */

export interface LotStock {
    id: number
    qte: number
    date_entree: string | Date | null | undefined   // date d'entrée en stock (FIFO) - ex. Stocks.createdAt / date_production
    date_expiration?: string | Date | null           // FEFO - absente/null = pas de péremption connue
}

// Les dates de production sont stockées au format JJ-MM-AAAA (formatDate du
// POS) : new Date('02-12-2026') les lirait comme le 12 février (format US),
// ou pas du tout, et fausserait l'ordre FIFO.
export const toTime = (d: string | Date | null | undefined): number | null => {
    if (!d) return null
    const fr = typeof d === 'string' ? /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(d.trim()) : null
    const t = fr ? new Date(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1])).getTime() : new Date(d).getTime()
    return isNaN(t) ? null : t
}

/**
 * Trie les lots selon la méthode du produit :
 * - FIFO : date_entree la plus ancienne d'abord (sans date_entree valide, le
 *   lot est traité comme le plus récent possible - consommé en dernier, par
 *   prudence, pour ne jamais vider un lot dont l'ancienneté réelle est inconnue).
 * - FEFO : date_expiration la plus proche d'abord ; un lot SANS date
 *   d'expiration connue n'a par définition aucune urgence de péremption - il
 *   est trié après tous les lots ayant une date (gestion sûre explicitement
 *   demandée), puis par date_entree (FIFO) entre lots sans expiration.
 */
export function trierLots(lots: LotStock[], methode: 'FIFO' | 'FEFO'): LotStock[] {
    const copie = [...lots]
    if (methode === 'FEFO') {
        return copie.sort((a, b) => {
            const ea = toTime(a.date_expiration)
            const eb = toTime(b.date_expiration)
            if (ea === null && eb === null) return (toTime(a.date_entree) ?? Infinity) - (toTime(b.date_entree) ?? Infinity)
            if (ea === null) return 1  // a sans expiration -> après b
            if (eb === null) return -1 // b sans expiration -> après a
            return ea - eb
        })
    }
    // FIFO
    return copie.sort((a, b) => {
        const da = toTime(a.date_entree)
        const db = toTime(b.date_entree)
        if (da === null && db === null) return 0
        if (da === null) return 1
        if (db === null) return -1
        return da - db
    })
}

/**
 * Alloue une quantité demandée sur les lots triés selon la méthode, du
 * premier lot (après tri) vers le dernier, jusqu'à épuisement de la demande
 * ou des lots. Ne mute jamais les lots fournis.
 */
export function allouerStock(lots: LotStock[], quantiteDemandee: number, methode: 'FIFO' | 'FEFO'): {
    allocations: { lot: LotStock, qte_allouee: number }[]
    reste: number
} {
    const tries = trierLots(lots.filter(l => l.qte > 0), methode)
    const allocations: { lot: LotStock, qte_allouee: number }[] = []
    let restant = quantiteDemandee
    for (const lot of tries) {
        if (restant <= 0) break
        const qte_allouee = Math.min(lot.qte, restant)
        if (qte_allouee > 0) {
            allocations.push({ lot, qte_allouee })
            restant -= qte_allouee
        }
    }
    return { allocations, reste: Math.max(restant, 0) }
}
