import { repartirEncaissements, pointsEncaissements, dueProducteurs } from '../helper.encaissements'
import { syntheseDecision, comportementRemboursement } from '../helper.analysecredit'

const jour = '2026-12-01T10:00:00Z'
const vente = (mode: string, total: number, x: any = {}) => ({ statut: 'validee', mode, total, currency: 'CDF', createdAt: jour, ...x })
const repartir = (ventes: any[], commandes: any[] = [], x: any = {}) => repartirEncaissements({ commandes, ventes, taux_change: 2800, ...x })
const n = (mode: string, nb: number) => Array.from({ length: nb }, () => vente(mode, 1000))

describe('répartition des encaissements', () => {
    test('en ligne et comptoir Mobile Money ensemble, espèces à part, USD converti', () => {
        const r = repartir([vente('cash', 40000), vente('mobile_money', 10, { currency: 'USD' })], [{ state: 4, prix_total: 32000, createdAt: jour }, { state: 0, prix_total: 9999, createdAt: jour }, { state: 1, prix_total: 9999, createdAt: jour }])
        expect(r.total).toEqual({ nombre: 3, montant_cdf: 100000 })
        expect(r.mobile_money).toEqual({ nombre: 2, montant_cdf: 60000, pct: 60 })
        expect(r.cash).toEqual({ nombre: 1, montant_cdf: 40000, pct: 40 })
        expect(r.detail.comptoir_mobile_money.montant_cdf).toBe(28000)
    })
    test('vente annulée ignorée, période respectée, parts = 100 %', () => {
        const r = repartir([vente('cash', 500, { statut: 'annulee' }), vente('cash', 700, { createdAt: '2025-01-01' }), vente('cash', 1), vente('mobile_money', 2)], [], { depuis: new Date('2025-12-15') })
        expect(r.total.nombre).toBe(2)
        expect(r.mobile_money.pct! + r.cash.pct!).toBe(100)
    })
    test('aucune vente : pas de pourcentage inventé', () => {
        expect(repartir([]).mobile_money.pct).toBeNull()
        expect(repartir([]).cash.pct).toBeNull()
    })
})

describe('score : le Mobile Money rapporte plus que les espèces', () => {
    const synthese = (encaissements: any, type: 'cooperative' | 'membre' = 'cooperative') => syntheseDecision({ type, montant_cdf: 100000, periode_mois: 12, dscr_reel: 2, remboursement: comportementRemboursement([]), encaissements })
    const point = (s: any) => s.detail_score.find((c: any) => c.critere === 'Encaissements et traçabilité')?.points

    test('5 points tout Mobile Money, 2 tout espèces, 0 sans vente', () => {
        expect(pointsEncaissements(repartir(n('mobile_money', 5)))).toBe(5)
        expect(pointsEncaissements(repartir(n('cash', 5)))).toBe(2)
        expect(pointsEncaissements(repartir([]))).toBe(0)
        expect(pointsEncaissements(repartir(n('mobile_money', 1)))).toBe(3)
    })
    test('total toujours sur 100, bloc financier 20 + 5', () => {
        const mm = synthese(repartir(n('mobile_money', 6))), cash = synthese(repartir(n('cash', 6)))
        expect(mm.detail_score.map((c) => c.max)).toEqual([30, 20, 5, 15, 10, 10, 10])
        expect([point(mm), point(cash)]).toEqual([5, 2])
        expect(mm.score - cash.score).toBe(3)
        expect(cash.points_attention.join(' ')).toMatch(/100 % des ventes payées en espèces/)
        expect(synthese(null).donnees_manquantes.join(' ')).toMatch(/Mobile Money \/ espèces/)
    })
    test('membre : score inchangé', () => {
        expect(synthese(null, 'membre').detail_score.map((c) => c.max)).toEqual([30, 25, 15, 10, 10, 10])
    })
})

test('part des producteurs calculée sur les lots vendus', () => {
    const lignes = [{ lots: [{ id_historique: 1, qte: 5 }] }, { lots: '[{"id_historique":2,"qte":2}]' }, { lots: null }]
    expect(dueProducteurs(lignes, [{ id: 1, qte: 10, montant_net_producteur: 9000, montant_cdf: 10000 }, { id: 2, qte: 4, montant_cdf: 8000 }])).toBe(8500)
})
