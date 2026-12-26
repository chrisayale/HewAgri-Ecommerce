/**
 * Répartition des ventes encaissées d'une coopérative par moyen de paiement
 * (fonctions pures). Trois circuits :
 * - en ligne : commande payée par Mobile Money à KivuGreen, confirmée par l'opérateur ;
 * - comptoir Mobile Money : vente directe, avec le numéro de transaction ;
 * - comptoir espèces : vente directe déclarée par la coopérative, sans preuve externe.
 */
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : null)

export interface PartEncaissement { nombre: number, montant_cdf: number, pct: number | null }
export interface RepartitionEncaissements {
    total: { nombre: number, montant_cdf: number }
    mobile_money: PartEncaissement
    cash: PartEncaissement
    detail: { en_ligne: PartEncaissement, comptoir_mobile_money: PartEncaissement, comptoir_cash: PartEncaissement }
}

/** Commandes payées (3) ou livrées (4) + ventes directes validées. Sans taux de change, un montant en USD est ignoré. */
export function repartirEncaissements({ commandes, ventes, taux_change, depuis }: { commandes: any[], ventes: any[], taux_change: number | null | undefined, depuis?: Date | null }): RepartitionEncaissements {
    const taux = Number(taux_change) || 0
    const cumul = { en_ligne: { n: 0, m: 0 }, comptoir_mobile_money: { n: 0, m: 0 }, comptoir_cash: { n: 0, m: 0 } }
    const ajouter = (cle: keyof typeof cumul, x: any, montant: any) => {
        if (depuis && !(new Date(x.createdAt) >= depuis)) return
        const brut = Number(montant) || 0
        const cdf = String(x.currency || 'CDF').toUpperCase() === 'USD' ? brut * taux : brut
        if (cdf <= 0) return
        cumul[cle].n += 1
        cumul[cle].m += cdf
    }
    for (const c of commandes) if ([3, 4].includes(Number(c.state))) ajouter('en_ligne', c, c.prix_total)
    for (const v of ventes) if (v.statut === 'validee') ajouter(v.mode === 'cash' ? 'comptoir_cash' : 'comptoir_mobile_money', v, v.total)

    const mm = { n: cumul.en_ligne.n + cumul.comptoir_mobile_money.n, m: cumul.en_ligne.m + cumul.comptoir_mobile_money.m }
    const total = mm.m + cumul.comptoir_cash.m
    const part = ({ n, m }: { n: number, m: number }): PartEncaissement => ({ nombre: n, montant_cdf: Math.round(m), pct: pct(m, total) })
    const mobile_money = part(mm)
    return {
        total: { nombre: mm.n + cumul.comptoir_cash.n, montant_cdf: Math.round(total) },
        mobile_money,
        // Complément à 100 : les deux parts affichées font toujours 100 %.
        cash: { ...part(cumul.comptoir_cash), pct: mobile_money.pct == null ? null : Math.round((100 - mobile_money.pct) * 10) / 10 },
        detail: { en_ligne: part(cumul.en_ligne), comptoir_mobile_money: part(cumul.comptoir_mobile_money), comptoir_cash: part(cumul.comptoir_cash) },
    }
}

/** Date à partir de laquelle les ventes comptent pour le crédit : les 12 derniers mois. */
export const ilYADouzeMois = (maintenant = new Date()) => { const d = new Date(maintenant); d.setFullYear(d.getFullYear() - 1); return d }

export const POINTS_ENCAISSEMENTS = 5
/** Une vente en espèces vaut 40 % d'une vente Mobile Money : aucune trace chez un opérateur. */
export const POIDS_CASH = 0.4
const VENTES_MIN = 5

/** Points « Encaissements et traçabilité » : 5 si tout est en Mobile Money, 2 si tout est en espèces, réduits sous 5 ventes. */
export function pointsEncaissements(r: RepartitionEncaissements | null | undefined): number {
    if (!r || r.mobile_money.pct == null) return 0
    const mm = r.mobile_money.pct / 100
    return POINTS_ENCAISSEMENTS * (mm + (1 - mm) * POIDS_CASH) * (r.total.nombre < VENTES_MIN ? 0.6 : 1)
}

/** Part des producteurs dans les produits vendus au comptoir (lots réellement sortis du stock). */
export function dueProducteurs(lignesVente: any[], livraisons: any[]): number {
    const parId = new Map(livraisons.map((l) => [Number(l.id), l]))
    let total = 0
    for (const ligne of lignesVente) {
        const lots = typeof ligne.lots === 'string' ? JSON.parse(ligne.lots) : ligne.lots
        for (const lot of Array.isArray(lots) ? lots : []) {
            const l = parId.get(Number(lot.id_historique))
            const valeur = Number(l?.montant_net_producteur ?? l?.montant_cdf) || 0
            if (Number(l?.qte) > 0) total += (Number(lot.qte) || 0) * (valeur / Number(l.qte))
        }
    }
    return Math.round(total)
}
