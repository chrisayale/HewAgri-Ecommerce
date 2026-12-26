import { moisCouverts, vueEnsemble } from '../helper.vueensemble'

const base = { commandes: [], ventes: [], lots: [], stocks: [], credits: [], produits: [{ id: 1, produit: 'Maïs' }], unites: [{ id: 1, unity: 'kg' }, { id: 2, unity: 'sac' }], taux_change: 2800, maintenant: new Date(2026, 11, 26) }
const d = new Date(2026, 11, 5)

describe('mois couverts', () => {
    it('12 mois par défaut, la période choisie sinon, 24 au plus', () => {
        const m = moisCouverts(null, null, base.maintenant); expect(m).toHaveLength(12); expect([m[0], m[11]]).toEqual(['2026-01', '2026-12'])
        expect(moisCouverts(new Date(2025, 10, 15), new Date(2026, 1, 1))).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
        expect(moisCouverts(new Date(2010, 0, 1), base.maintenant)).toHaveLength(24); expect(moisCouverts(new Date(2027, 0, 1), base.maintenant)).toEqual([])
    })
})

describe('vue d’ensemble', () => {
    it('compte les ventes livrées et payées, pas les autres', () => {
        const r = vueEnsemble({ ...base, commandes: [[4, 100], [3, 50], [2, 999], [1, 999], [0, 999]].map(([state, prix_total]) => ({ state, prix_total, currency: 'CDF', createdAt: d })), ventes: [{ statut: 'validee', mode: 'cash', total: '10.00', currency: 'USD', createdAt: d }] })
        expect(r.ventes.repartition.total).toEqual({ nombre: 3, montant_cdf: 28150 })
        expect(r.ventes.etats_commandes).toEqual({ non_payees: 1, annulees: 1, en_livraison: 1, payees: 1, livrees: 1 })
        expect(r.mensuel[11]).toMatchObject({ mois: '2026-12', ventes_cdf: 28150 })
        expect(r.ventes.partage).toEqual({ ventes: 2, renseignees: 0, commission_cooperative: {}, net_producteurs: {} })
    })
    it('regroupe par produit sans mélanger les unités', () => {
        const l = (x: any) => ({ TblEcomProduitId: 1, TblEcomUnitesmesureId: 1, TblEcomUserId: 7, qte: 10, montant_cdf: 1000, createdAt: d, ...x })
        const r = vueEnsemble({ ...base, lots: [l({}), l({ TblEcomUserId: 8 }), l({ TblEcomUnitesmesureId: 2, qte: 2, montant_cdf: null, prix_unitaire: 5, currency: 'USD' })], stocks: [{ TblEcomProduitId: 1, TblEcomUnitesmesureId: 1, qte: 3, qte_critique: 5 }, { TblEcomProduitId: 9, TblEcomUnitesmesureId: 1, qte: 8, qte_critique: 0 }] })
        expect(r.approvisionnements).toEqual({ livraisons: 3, valeur_cdf: 30000, quantites: { kg: 20, sac: 2 }, producteurs: 2 })
        expect(r.produits[0]).toMatchObject({ produit: 'Maïs', livre: { kg: 20, sac: 2 }, producteurs: 2, stock: { kg: 3 }, stock_faible: true })
        expect(r.produits[1]).toMatchObject({ produit: 'Produit n° 9', livraisons: 0, stock_faible: false })
    })
    it('sépare les crédits par type, état et devise', () => {
        const c = (type_credit: string, status: number, montant: number, currency: string, statut_remboursement: any = null) => ({ type_credit, status, montant, currency, statut_remboursement })
        const r = vueEnsemble({ ...base, credits: [c('cooperative', 1, 100, 'USD', 'en_cours'), c('cooperative', 1, 5000, 'CDF', 'solde'), c('cooperative', 3, 1, 'CDF'), c('member', 0, 20, 'USD')] })
        expect(r.credits.cooperative).toMatchObject({ total: 3, en_cours: { nombre: 1, montants: { USD: 100 } }, soldes: 1, defauts: 0, etats: { valides: { nombre: 2, montants: { USD: 100, CDF: 5000 } }, rejetes: { nombre: 1 } } })
        expect(r.credits.membres.etats.en_attente).toEqual({ nombre: 1, montants: { USD: 20 } })
    })
    it('ne tombe pas sur une coopérative vide ou sans taux', () => { const r = vueEnsemble({ ...base, taux_change: null }); expect(r.produits).toEqual([]); expect(r.ventes.repartition.mobile_money.pct).toBeNull() })
})
