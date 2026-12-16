/**
 * Informations de production (pures, sans DB) affichées au client : saison
 * agricole, période de récolte, origine - utilisées par la fiche produit et
 * les documents de commande (facture, bon de livraison).
 */

/**
 * Saison agricole de l'Est de la RDC déduite du mois de production :
 * A = septembre → janvier, B = février → juin, C = juillet → août (saison sèche / marais).
 * La campagne saisie sur l'approvisionnement (Stocks.campagne) reste prioritaire.
 */
export function saisonAgricole(date: string | Date | null | undefined): { code: 'A' | 'B' | 'C', libelle: string, annee: number } | null {
    if (!date) return null
    const d = new Date(date)
    if (Number.isNaN(d.getTime())) return null
    const mois = d.getMonth() + 1
    const annee = d.getFullYear()
    if (mois >= 9) return { code: 'A', libelle: `Saison A ${annee}-${annee + 1} (sept. → janv.)`, annee }
    if (mois === 1) return { code: 'A', libelle: `Saison A ${annee - 1}-${annee} (sept. → janv.)`, annee: annee - 1 }
    if (mois <= 6) return { code: 'B', libelle: `Saison B ${annee} (févr. → juin)`, annee }
    return { code: 'C', libelle: `Saison C ${annee} (juil. → août)`, annee }
}

export interface LotProduction {
    date_production?: string | null
    qte?: number | null
    qte_restante?: number | null
    id_membre?: number | null
    campagne?: string | null
    annee?: number | null
    date_expiration?: string | null
}

export interface SyntheseProduction {
    nombre_lots: number
    nombre_producteurs: number
    premiere_production: string | null
    derniere_production: string | null
    saisons: string[]
    expiration_proche: string | null
}

const jour = (d: Date) => d.toISOString().slice(0, 10)

/** Synthèse des lots encore disponibles (qte_restante > 0, ou qte si non suivi). */
export function syntheseProduction(lots: LotProduction[]): SyntheseProduction {
    const actifs = lots.filter((l) => (l.qte_restante ?? l.qte ?? 0) > 0)
    const dates = actifs.map((l) => new Date(String(l.date_production))).filter((d) => !Number.isNaN(d.getTime())).sort((a, b) => a.getTime() - b.getTime())
    const saisons = new Set<string>()
    for (const l of actifs) {
        if (l.campagne && String(l.campagne).trim()) saisons.add(`${String(l.campagne).trim()}${l.annee ? ` ${l.annee}` : ''}`)
        else {
            const s = saisonAgricole(l.date_production)
            if (s) saisons.add(s.libelle)
        }
    }
    const expirations = actifs.map((l) => new Date(String(l.date_expiration))).filter((d) => !Number.isNaN(d.getTime())).sort((a, b) => a.getTime() - b.getTime())
    return {
        nombre_lots: actifs.length,
        nombre_producteurs: new Set(actifs.map((l) => l.id_membre).filter((x) => x !== null && x !== undefined)).size,
        premiere_production: dates.length ? jour(dates[0]) : null,
        derniere_production: dates.length ? jour(dates[dates.length - 1]) : null,
        saisons: Array.from(saisons),
        expiration_proche: expirations.length ? jour(expirations[0]) : null,
    }
}

/** Statut d'une commande lisible par le client (Commandes.state). */
export function statutCommande(state: number | null | undefined): { code: string, libelle: string, etape: number } {
    switch (Number(state)) {
        case 1: return { code: 'annulee', libelle: 'Annulée', etape: -1 }
        case 2: return { code: 'en_livraison', libelle: 'En cours de livraison', etape: 3 }
        case 3: return { code: 'payee', libelle: 'Payée — en préparation', etape: 2 }
        case 4: return { code: 'livree', libelle: 'Livrée', etape: 4 }
        default: return { code: 'en_attente_paiement', libelle: 'En attente de paiement', etape: 1 }
    }
}
