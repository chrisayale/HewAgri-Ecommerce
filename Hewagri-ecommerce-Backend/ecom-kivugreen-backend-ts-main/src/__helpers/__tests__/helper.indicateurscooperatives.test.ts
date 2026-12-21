import { calculerIndicateursCooperatives } from '../helper.indicateurscooperatives'

const M = new Date('2026-12-21T12:00:00Z')
const jours = (n: number) => new Date(M.getTime() - n * 86400000)

it('agrège ventes par transaction, membres, production en kg et stock par coopérative', () => {
    const r = calculerIndicateursCooperatives({
        maintenant: M, taux: 2800,
        commandes: [
            { transaction: 'T1', state: 4, prix_total: 10, currency: 'USD', id_cooperative: 5, createdby: 9, createdAt: jours(5) },
            { transaction: 'T1', state: 4, prix_total: 1000, currency: 'CDF', id_cooperative: 5, createdby: 9, createdAt: jours(5) },
            { transaction: 'T2', state: 3, prix_total: 2000, currency: 'CDF', id_cooperative: 5, createdby: 7, createdAt: jours(60) },
            { transaction: 'T3', state: 0, prix_total: 9999, currency: 'CDF', id_cooperative: 5, createdby: 8, createdAt: jours(1) },
            { transaction: 'T4', state: 2, prix_total: 500, currency: 'CDF', id_cooperative: 6, createdby: 9, createdAt: jours(2) },
        ],
        membres: [{ TblEcomCooperativeId: 5, createdAt: jours(3) }, { TblEcomCooperativeId: 5, createdAt: jours(90) }],
        apports: [{ coop: 5, qte: 2, unite: 'Tonne', createdAt: jours(10) }, { coop: 5, qte: 50, unite: 'kg' }, { coop: 5, qte: 4, unite: 'sac' }],
        stocks: [{ id_cooperative: 5 }, { id_cooperative: 5 }, { id_cooperative: 6 }],
    })
    expect(r[5]).toMatchObject({
        commandes_payees: 2, commandes_a_livrer: 1, ventes_cdf: 31000, ventes_30j_cdf: 29000, clients: 2,
        membres: 2, membres_30j: 1, apports: 3, production_kg: 2050, stocks: 2,
    })
    expect(r[5].derniere_vente).toBe(jours(5).toISOString())
    expect(r[5].derniere_activite).toBe(jours(1).toISOString())
    expect(r[6]).toMatchObject({ commandes_payees: 1, ventes_cdf: 500, membres: 0, stocks: 1 })
})

it('ignore les lignes sans coopérative', () => {
    expect(calculerIndicateursCooperatives({ maintenant: M, taux: 0, commandes: [{ state: 4, prix_total: 5 }], membres: [{}], apports: [{ coop: null, qte: 1, unite: 'kg' }], stocks: [{}] })).toEqual({})
})
