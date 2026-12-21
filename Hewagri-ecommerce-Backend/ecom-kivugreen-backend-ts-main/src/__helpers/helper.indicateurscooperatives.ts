/**
 * Indicateurs par coopérative pour la liste de l'admin plateforme
 * (GET /statistiques/stat/cooperatives) : un seul passage sur les tables,
 * pas une requête par ligne. Mêmes règles que le tableau de pilotage :
 * une commande = une transaction, vendue = état 2, 3 ou 4, montants en CDF,
 * production totalisée en kg seulement pour les unités kg / tonne.
 */
import { enCdf } from './helper.pilotage'

export interface EntreeIndicateurs {
    maintenant: Date
    taux: number
    commandes: { transaction?: string | null, state: number | string | null, prix_total?: number | string | null, currency?: string | null, id_cooperative?: number | null, createdby?: number | null, createdAt?: Date | string | null }[]
    membres: { TblEcomCooperativeId?: number | null, createdAt?: Date | string | null }[]
    apports: { coop: number | null, qte: number | string | null, unite: string | null, createdAt?: Date | string | null }[]
    stocks: { id_cooperative?: number | null }[]
}

export interface IndicateursCooperative {
    membres: number
    membres_30j: number
    ventes_cdf: number
    ventes_30j_cdf: number
    commandes_payees: number
    commandes_a_livrer: number
    clients: number
    production_kg: number
    apports: number
    stocks: number
    derniere_vente: string | null
    derniere_activite: string | null
}

const vendue = (s: unknown) => [2, 3, 4].includes(Number(s))
const temps = (d: unknown) => { const t = d ? new Date(d as any).getTime() : NaN; return Number.isFinite(t) ? t : null }
const kg = (q: unknown, unite: string | null) => {
    const x = Number(q); if (!Number.isFinite(x) || x <= 0) return 0
    return /^kg|kilo/i.test(unite || '') ? x : /^t(onne)?s?$/i.test(unite || '') ? x * 1000 : 0
}

export function calculerIndicateursCooperatives(e: EntreeIndicateurs): Record<number, IndicateursCooperative> {
    const il30 = e.maintenant.getTime() - 30 * 86400000
    const r: Record<number, IndicateursCooperative> = {}
    const dernieres: Record<number, { vente: number | null, activite: number | null }> = {}
    const de = (id: unknown) => {
        const k = Number(id)
        if (!Number.isFinite(k) || k <= 0) return null
        if (!r[k]) {
            r[k] = { membres: 0, membres_30j: 0, ventes_cdf: 0, ventes_30j_cdf: 0, commandes_payees: 0, commandes_a_livrer: 0, clients: 0, production_kg: 0, apports: 0, stocks: 0, derniere_vente: null, derniere_activite: null }
            dernieres[k] = { vente: null, activite: null }
        }
        return k
    }
    const actif = (k: number, t: number | null) => { if (t !== null && (dernieres[k].activite === null || t > (dernieres[k].activite as number))) dernieres[k].activite = t }

    // Commandes : regroupées par (coopérative, transaction).
    const tx = new Map<string, { k: number, cdf: number, vendue: boolean, a_livrer: boolean, t: number | null, client: unknown }>()
    for (const c of e.commandes) {
        const k = de(c.id_cooperative); if (k === null) continue
        const cle = `${k}|${c.transaction || `l${tx.size}`}`
        const g = tx.get(cle) || { k, cdf: 0, vendue: vendue(c.state), a_livrer: Number(c.state) === 3, t: temps(c.createdAt), client: c.createdby }
        g.cdf += enCdf(c.prix_total, c.currency, e.taux)
        tx.set(cle, g)
    }
    const clients: Record<number, Set<unknown>> = {}
    for (const g of tx.values()) {
        actif(g.k, g.t)
        if (!g.vendue) continue
        const i = r[g.k]
        i.commandes_payees += 1; i.ventes_cdf += g.cdf
        if (g.a_livrer) i.commandes_a_livrer += 1
        if (g.t !== null && g.t >= il30) i.ventes_30j_cdf += g.cdf
        if (g.t !== null && (dernieres[g.k].vente === null || g.t > (dernieres[g.k].vente as number))) dernieres[g.k].vente = g.t
        if (g.client) (clients[g.k] ||= new Set()).add(g.client)
    }
    for (const m of e.membres) {
        const k = de(m.TblEcomCooperativeId); if (k === null) continue
        const t = temps(m.createdAt)
        r[k].membres += 1
        if (t !== null && t >= il30) r[k].membres_30j += 1
        actif(k, t)
    }
    for (const a of e.apports) {
        const k = de(a.coop); if (k === null) continue
        r[k].apports += 1; r[k].production_kg += kg(a.qte, a.unite)
        actif(k, temps(a.createdAt))
    }
    for (const s of e.stocks) { const k = de(s.id_cooperative); if (k !== null) r[k].stocks += 1 }

    for (const [id, i] of Object.entries(r)) {
        const d = dernieres[Number(id)]
        i.ventes_cdf = Math.round(i.ventes_cdf); i.ventes_30j_cdf = Math.round(i.ventes_30j_cdf); i.production_kg = Math.round(i.production_kg)
        i.clients = clients[Number(id)]?.size || 0
        i.derniere_vente = d.vente !== null ? new Date(d.vente).toISOString() : null
        i.derniere_activite = d.activite !== null ? new Date(d.activite).toISOString() : null
    }
    return r
}
