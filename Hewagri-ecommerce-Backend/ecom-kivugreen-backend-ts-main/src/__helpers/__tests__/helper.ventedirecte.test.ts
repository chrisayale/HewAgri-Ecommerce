import { prixPropose, syntheseVentes, validerVente } from '../helper.ventedirecte'

const comptes = [{ operateur: 'M-Pesa', numero: '0810000001', nom_compte: 'Coop' }]
const base = { cle_client: 'k1', mode: 'cash', currency: 'CDF', lignes: [{ id_produit: 1, qte: 3, prix_unitaire: 1500 }, { id_produit: 2, qte: 1, prix_unitaire: 999.99 }] }
const erreur = (b: any) => (validerVente({ ...base, ...b }, comptes) as any).erreur
const vente = (b: any = {}) => (validerVente({ ...base, ...b }, comptes) as any).vente

describe('validerVente', () => {
    it('recalcule le total et ignore celui du client', () => {
        expect(vente({ total: 1 }).total).toBe(5499.99)
        expect(vente()).toMatchObject({ montant_recu: 5499.99, monnaie_rendue: 0 })
    })
    it('calcule la monnaie à rendre', () => expect(vente({ montant_recu: 6000 }).monnaie_rendue).toBe(500.01))
    it('Mobile Money : reprend le compte enregistré et normalise la transaction', () => {
        expect(vente({ mode: 'mobile_money', compte_numero: '0810000001', operateur: 'Faux', numero_transaction: ' ab 12.cd ' })).toMatchObject({ operateur: 'M-Pesa', numero_transaction: 'AB12.CD', montant_recu: 5499.99 })
    })
    it.each([
        ['clé absente', { cle_client: '' }], ['mode inconnu', { mode: 'credit' }], ['devise inconnue', { currency: 'EUR' }], ['panier vide', { lignes: [] }],
        ['quantité nulle', { lignes: [{ id_produit: 1, qte: 0, prix_unitaire: 1 }] }], ['quantité négative', { lignes: [{ id_produit: 1, qte: -2, prix_unitaire: 1 }] }],
        ['quantité décimale', { lignes: [{ id_produit: 1, qte: 1.5, prix_unitaire: 1 }] }], ['prix nul', { lignes: [{ id_produit: 1, qte: 1, prix_unitaire: 0 }] }],
        ['prix infini', { lignes: [{ id_produit: 1, qte: 1, prix_unitaire: Infinity }] }], ['produit en double', { lignes: [base.lignes[0], base.lignes[0]] }],
        ['montant reçu trop faible', { montant_recu: 100 }], ['montant reçu illisible', { montant_recu: 'abc' }],
        ['compte étranger', { mode: 'mobile_money', compte_numero: '0999', numero_transaction: 'ABCD' }], ['transaction absente', { mode: 'mobile_money', compte_numero: '0810000001' }],
    ])('refuse : %s', (_t, b) => expect(erreur(b)).toEqual(expect.any(String)))
})

it('prix proposé : en ligne, puis dernière vente, puis coût', () => {
    const dernier = { prix: 5, currency: 'USD' }
    expect(prixPropose({ est_en_ligne: true, prix_en_ligne: 900, currency: 'CDF', dernier, cout: 500 })).toEqual({ prix: 900, currency: 'CDF', source: 'en_ligne' })
    expect(prixPropose({ est_en_ligne: false, prix_en_ligne: 900, currency: 'CDF', dernier, cout: 500 })).toEqual({ prix: 5, currency: 'USD', source: 'derniere_vente' })
    expect(prixPropose({ currency: null, cout: 500 })).toEqual({ prix: 500, currency: 'CDF', source: 'cout' })
    expect(prixPropose({}).prix).toBeNull()
})

it('synthèse : sépare devises et modes, exclut les ventes annulées', () => {
    const v = (id: number, statut: string, mode: string, currency: string, total: any) => ({ id, statut, mode, currency, total })
    const l = (id_vente: number, qte: number, total: number) => ({ id_vente, id_produit: 1, produit: 'Maïs', unite: 'kg', qte, total })
    const s = syntheseVentes([v(1, 'validee', 'cash', 'CDF', '100.10'), v(2, 'validee', 'mobile_money', 'CDF', 200.2), v(3, 'annulee', 'cash', 'CDF', 999), v(4, 'validee', 'cash', 'USD', 3)], [l(1, 1, 100.1), l(2, 2, 200.2), l(3, 9, 999), l(4, 1, 3)])
    expect(s).toMatchObject({ nb_ventes: 3, nb_annulees: 1, devises: { CDF: { cash: 100.1, mobile_money: 200.2, total: 300.3 }, USD: { cash: 3, mobile_money: 0, total: 3 } }, produits: [{ qte: 4, CDF: 300.3, USD: 3 }] })
})
