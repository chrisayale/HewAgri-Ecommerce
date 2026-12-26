/** Vue d'ensemble détaillée d'une coopérative pour l'administration (fonctions pures, voir controller.vueensemble.ts). */
import { repartirEncaissements } from './helper.encaissements'

const n = (v: any) => Number(v) || 0
const enCdf = (montant: any, currency: any, taux: number) => n(montant) * (String(currency || 'CDF').toUpperCase() === 'USD' ? taux : 1)
const ETATS_COMMANDE: Record<number, string> = { 0: 'non_payees', 1: 'annulees', 2: 'en_livraison', 3: 'payees', 4: 'livrees' }
const ETATS_CREDIT: Record<number, string> = { 0: 'en_attente', 1: 'valides', 2: 'en_examen', 3: 'rejetes' }
export const MAX_MOIS = 24

/** Montants ajoutés devise par devise, jamais mélangés. */
const parDevise = (lignes: any[], champ: string) => lignes.reduce((s: Record<string, number>, l) => { const d = String(l.currency || 'CDF').toUpperCase(); s[d] = Math.round(((s[d] || 0) + n(l[champ])) * 100) / 100; return s }, {})

/** Mois couverts (AAAA-MM) : la période choisie, sinon les 12 derniers mois. Au plus 24, les plus récents. */
export function moisCouverts(debut: Date | null, fin: Date | null, maintenant = new Date()): string[] {
    const f = fin || maintenant, mois: string[] = []
    const d = debut || new Date(f.getFullYear(), f.getMonth() - 11, 1)
    for (let y = f.getFullYear(), m = f.getMonth(); mois.length < MAX_MOIS && (y > d.getFullYear() || (y === d.getFullYear() && m >= d.getMonth()));) {
        mois.unshift(`${y}-${String(m + 1).padStart(2, '0')}`)
        if (--m < 0) { m = 11; y-- }
    }
    return mois
}
const moisDe = (x: any) => { const d = new Date(x); return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export function vueEnsemble({ commandes, ventes, lots, stocks, credits, produits, unites, taux_change, debut = null, fin = null, maintenant = new Date() }: {
    commandes: any[], ventes: any[], lots: any[], stocks: any[], credits: any[], produits: any[], unites: any[], taux_change: any, debut?: Date | null, fin?: Date | null, maintenant?: Date
}) {
    const taux = n(taux_change)
    const nomProduit = new Map(produits.map((p) => [Number(p.id), p.produit])), nomUnite = new Map(unites.map((u) => [Number(u.id), u.unity]))
    const payees = commandes.filter((c) => [3, 4].includes(n(c.state)))
    const avecDetail = payees.filter((c) => c.montant_net_producteur != null)

    const etats: Record<string, number> = { non_payees: 0, annulees: 0, en_livraison: 0, payees: 0, livrees: 0 }
    for (const c of commandes) { const e = ETATS_COMMANDE[n(c.state)]; if (e) etats[e] += 1 }

    const mois = new Map(moisCouverts(debut, fin, maintenant).map((m) => [m, { mois: m, ventes_cdf: 0, approvisionnements_cdf: 0 }]))
    const ajouter = (date: any, cle: 'ventes_cdf' | 'approvisionnements_cdf', montant: number) => { const m = mois.get(moisDe(date)); if (m) m[cle] += montant }
    payees.forEach((c) => ajouter(c.createdAt, 'ventes_cdf', enCdf(c.prix_total, c.currency, taux)))
    ventes.forEach((v) => ajouter(v.createdAt, 'ventes_cdf', enCdf(v.total, v.currency, taux)))

    const parProduit = new Map<number, any>()
    const ligne = (id: number, u: any) => {
        if (!parProduit.has(id)) parProduit.set(id, { id_produit: id, produit: nomProduit.get(id) || `Produit n° ${id}`, livre: {}, valeur_cdf: 0, livraisons: 0, producteurs: new Set(), derniere: null, stock: {}, stock_faible: false, en_ligne: false })
        return { p: parProduit.get(id), unite: nomUnite.get(Number(u)) || 'unité' }
    }
    const producteurs = new Set<number>(), quantites: Record<string, number> = {}
    let valeur = 0
    for (const l of lots) {
        const { p, unite } = ligne(n(l.TblEcomProduitId), l.TblEcomUnitesmesureId)
        // Les livraisons d'avant la validation KivuGreen n'ont pas de montant en CDF : quantité x prix du jour.
        const cdf = l.montant_cdf != null ? n(l.montant_cdf) : enCdf(n(l.qte) * n(l.prix_unitaire), l.currency, taux)
        p.livre[unite] = (p.livre[unite] || 0) + n(l.qte); quantites[unite] = (quantites[unite] || 0) + n(l.qte)
        p.valeur_cdf += cdf; valeur += cdf; p.livraisons += 1
        if (l.TblEcomUserId) { p.producteurs.add(n(l.TblEcomUserId)); producteurs.add(n(l.TblEcomUserId)) }
        if (l.createdAt && (!p.derniere || new Date(l.createdAt) > new Date(p.derniere))) p.derniere = l.createdAt
        ajouter(l.createdAt, 'approvisionnements_cdf', cdf)
    }
    for (const s of stocks) {
        const { p, unite } = ligne(n(s.TblEcomProduitId), s.TblEcomUnitesmesureId)
        p.stock[unite] = (p.stock[unite] || 0) + n(s.qte)
        if (n(s.qte) <= n(s.qte_critique)) p.stock_faible = true
        if (s.est_en_ligne && n(s.qte_en_ligne) > 0) p.en_ligne = true
    }

    const credit = (type: string) => {
        const l = credits.filter((c) => c.type_credit === type)
        return {
            total: l.length,
            etats: Object.fromEntries(Object.entries(ETATS_CREDIT).map(([code, cle]) => { const x = l.filter((c) => n(c.status) === Number(code)); return [cle, { nombre: x.length, montants: parDevise(x, 'montant') }] })),
            en_cours: (() => { const x = l.filter((c) => n(c.status) === 1 && c.statut_remboursement === 'en_cours'); return { nombre: x.length, montants: parDevise(x, 'montant') } })(),
            soldes: l.filter((c) => c.statut_remboursement === 'solde').length, defauts: l.filter((c) => c.statut_remboursement === 'defaut').length,
        }
    }

    return {
        taux_change: taux || null,
        ventes: {
            repartition: repartirEncaissements({ commandes, ventes, taux_change: taux }), etats_commandes: etats, total_commandes: commandes.length,
            // Les anciennes commandes n'ont pas ce partage : la page le dit au lieu d'afficher 0.
            partage: { ventes: payees.length, renseignees: avecDetail.length, commission_cooperative: parDevise(avecDetail, 'montant_commission_cooperative'), net_producteurs: parDevise(avecDetail, 'montant_net_producteur') },
        },
        approvisionnements: { livraisons: lots.length, valeur_cdf: Math.round(valeur), quantites, producteurs: producteurs.size },
        produits: Array.from(parProduit.values()).map((p) => ({ ...p, producteurs: p.producteurs.size, valeur_cdf: Math.round(p.valeur_cdf) })).sort((a, b) => b.valeur_cdf - a.valeur_cdf || a.produit.localeCompare(b.produit, 'fr')),
        credits: { cooperative: credit('cooperative'), membres: credit('member') },
        mensuel: Array.from(mois.values()).map((m) => ({ ...m, ventes_cdf: Math.round(m.ventes_cdf), approvisionnements_cdf: Math.round(m.approvisionnements_cdf) })),
    }
}
