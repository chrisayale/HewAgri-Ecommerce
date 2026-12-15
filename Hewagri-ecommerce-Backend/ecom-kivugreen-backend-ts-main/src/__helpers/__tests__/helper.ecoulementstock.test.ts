import { analyserEcoulement } from '../helper.ecoulementstock'

const auj = new Date('2026-12-15T12:00:00Z')
const p = (id: number, qte: number, qte_critique = 0, extra: any = {}) => ({ id_produit: id, produit: `P${id}`, qte, qte_critique, unity: 'kg', ...extra })

describe('analyserEcoulement', () => {
    it('calcule écoulé, taux, vitesse sur ventes récentes, couverture et quantité à commander', () => {
        const r = analyserEcoulement({
            aujourdhui: auj,
            produits: [p(1, 30, 40, { cout_unitaire: 100, currency_cout: 'CDF' })],
            entrees: [{ id_produit: 1, qte: 100, date: '01-10-2026', id_membre: 7 }, { id_produit: 1, qte: 20, date: '01-12-2026', id_membre: 8 }],
            ventes: [{ id_produit: 1, qte: 90, prix_total: 9000, currency: 'CDF', date: '2026-12-01T10:00:00Z' }],
        })
        const l = r.rows[0]
        expect(l.entre_total).toBe(120)
        expect(l.ecoule_total).toBe(90)
        expect(l.taux_ecoulement).toBe(75)
        expect(l.nb_producteurs).toBe(2)
        expect(l.derniere_entree?.slice(0, 10)).toBe('2026-12-01')
        expect(l.source_vitesse).toBe('ventes')
        expect(l.vitesse_jour).toBe(1)
        expect(l.couverture_jours).toBe(30)
        expect(l.statut).toBe('critique')
        expect(l.a_commander).toBe(40) // 30 j × 1 + seuil 40 − 30
        expect(l.valeur_stock).toBe(3000)
        expect(l.ventes.chiffre_affaires).toEqual({ CDF: 9000 })
        expect(r.synthese.critique).toBe(1)
    })

    it('rupture : jours en rupture depuis le dernier mouvement, vitesse estimée sans vente', () => {
        const r = analyserEcoulement({
            aujourdhui: auj,
            produits: [p(2, 0, 0, { dernier_mouvement: '2026-12-05T12:00:00Z' })],
            entrees: [{ id_produit: 2, qte: 50, date: '15-11-2026' }],
            ventes: [],
        })
        const l = r.rows[0]
        expect(l.statut).toBe('rupture')
        expect(l.jours_en_rupture).toBe(10)
        expect(l.source_vitesse).toBe('estimee')
        expect(l.sorties_hors_ventes).toBe(50)
        expect(l.a_commander).toBeGreaterThan(0)
    })

    it('trie ruptures puis seuil puis à surveiller ; produit sans mouvement reste ok', () => {
        const r = analyserEcoulement({
            aujourdhui: auj,
            produits: [p(3, 500), p(4, 10), p(5, 0)],
            entrees: [{ id_produit: 3, qte: 500, date: '01-01-2026' }, { id_produit: 4, qte: 100, date: '01-12-2026' }],
            ventes: [{ id_produit: 4, qte: 90, date: '2026-12-10T00:00:00Z' }],
        })
        expect(r.rows.map((l) => l.id_produit)).toEqual([5, 4, 3])
        expect(r.rows[1].statut).toBe('surveiller')
        expect(r.rows[2].statut).toBe('ok')
        expect(r.rows[2].couverture_jours).toBeNull()
        expect(r.synthese.sans_vente_90j).toBe(1)
    })
})
