/**
 * Données d'affichage de la liste des agriculteurs (GET /members/list) :
 * libellés des cultures et types d'agriculture déclarés, et activité réelle
 * de chaque membre (apports enregistrés). Production totalisée en kg
 * seulement pour les unités kg / tonne, jamais kg + sacs.
 */
import { LIBELLES_CULTURES, LIBELLES_TYPES_AGRICULTURE } from './helper.exploitationcooperative'

const enListe = (v: any): any[] => {
    if (Array.isArray(v)) return v
    if (typeof v === 'string') {
        const t = v.trim()
        if (t.startsWith('[')) { try { const p = JSON.parse(t); return Array.isArray(p) ? p : [] } catch { return [] } }
        return t ? t.split(/[,;]/).map((x) => x.trim()).filter(Boolean) : []
    }
    return []
}
const cle = (v: any) => String(typeof v === 'object' && v ? (v.id ?? v.code ?? v.culture ?? v.label ?? '') : v ?? '').trim()
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const libellesCultures = (v: any) => [...new Set(enListe(v).map(cle).filter(Boolean).map((c) => LIBELLES_CULTURES[c.toLowerCase()] || majuscule(c)))]
export const libellesTypesAgriculture = (v: any) => [...new Set(enListe(v).map(cle).filter(Boolean).map((c) => LIBELLES_TYPES_AGRICULTURE[c] || majuscule(c.replace(/_/g, ' '))))]

export interface ApportMembre { user: number | null, qte: number | string | null, unite: string | null, produit: string | null, createdAt?: Date | string | null }
export interface QuantiteProduit { produit: string, unite: string | null, quantite: number, apports: number }
export interface ActiviteMembre { apports: number, production_kg: number, premier_apport: string | null, dernier_apport: string | null, produits: string[], par_produit: QuantiteProduit[] }

export function agregerApportsParMembre(apports: ApportMembre[]): Record<number, ActiviteMembre> {
    const r: Record<number, { apports: number, production_kg: number, _p: Map<string, number>, _q: Map<string, QuantiteProduit>, _t: number | null, _t0: number | null }> = {}
    for (const a of apports) {
        const u = Number(a.user); if (!Number.isFinite(u) || u <= 0) continue
        const q = Number(a.qte); if (!Number.isFinite(q) || q <= 0) continue
        const m = (r[u] ||= { apports: 0, production_kg: 0, _p: new Map(), _q: new Map(), _t: null, _t0: null })
        m.apports += 1
        m.production_kg += /^kg|kilo/i.test(a.unite || '') ? q : /^t(onne)?s?$/i.test(a.unite || '') ? q * 1000 : 0
        if (a.produit) {
            m._p.set(a.produit, (m._p.get(a.produit) || 0) + 1)
            const k = `${a.produit}|${a.unite || ''}`
            const e = m._q.get(k) || { produit: a.produit, unite: a.unite, quantite: 0, apports: 0 }
            e.quantite += q; e.apports += 1; m._q.set(k, e)
        }
        const t = a.createdAt ? new Date(a.createdAt).getTime() : NaN
        if (Number.isFinite(t) && (m._t === null || t > m._t)) m._t = t
        if (Number.isFinite(t) && (m._t0 === null || t < m._t0)) m._t0 = t
    }
    const out: Record<number, ActiviteMembre> = {}
    for (const [u, m] of Object.entries(r)) {
        out[Number(u)] = {
            apports: m.apports,
            production_kg: Math.round(m.production_kg),
            premier_apport: m._t0 !== null ? new Date(m._t0).toISOString() : null,
            dernier_apport: m._t !== null ? new Date(m._t).toISOString() : null,
            produits: [...m._p.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p),
            par_produit: [...m._q.values()].sort((a, b) => b.apports - a.apports || b.quantite - a.quantite).slice(0, 8).map((x) => ({ ...x, quantite: Math.round(x.quantite * 100) / 100 })),
        }
    }
    return out
}
