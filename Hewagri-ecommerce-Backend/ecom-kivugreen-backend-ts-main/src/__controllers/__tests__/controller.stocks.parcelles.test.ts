/**
 * Approvisionnement rattaché aux parcelles du membre (controller.stocks.in) :
 * une production ↔ plusieurs parcelles, une parcelle ↔ plusieurs produits,
 * tout ou rien en cas d'erreur.
 */
const commit = jest.fn(), rollback = jest.fn()
jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class { }), transaction: jest.fn(async () => ({ commit, rollback })) } }))
function mockModel(methods: Record<string, any> = {}) { class M { } Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), findOrCreate: jest.fn(), bulkCreate: jest.fn(), ...methods }); return M }
jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }))
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }))
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }))
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }))
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }))
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }))
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }))
jest.mock('../../__models/model.parcelles', () => ({ Parcelles: mockModel() }))
jest.mock('../../__models/model.productionsparcelles', () => ({ ProductionsParcelles: mockModel() }))
jest.mock('../../__services/serives.all', () => ({ Services: { calcProductPrice: jest.fn().mockResolvedValue(1200) } }))

import { __controllerStocks } from '../controller.stocks'
import { Stocks } from '../../__models/model.stocks'
import { Produits } from '../../__models/model.produits'
import { Hasproducts } from '../../__models/model.hasproducts'
import { Configs } from '../../__models/model.configs'
import { Unites } from '../../__models/model.unitemesures'
import { Historiquesmembersstocks } from '../../__models/model.histories'
import { Cooperatives } from '../../__models/model.cooperatives'
import { Parcelles } from '../../__models/model.parcelles'
import { ProductionsParcelles } from '../../__models/model.productionsparcelles'

const m = (x: any) => x as Record<string, jest.Mock>
const row = (d: any, extra: any = {}) => ({ toJSON: () => d, ...extra })
const item = (id_produit: number, qte: number, parcelles?: any) => ({ id_produit, qte, prix_unitaire: 500, currency: 'CDF', date_production: '10-09-2026', id_member: 42, parcelles })
async function livrer(items: any[]) {
    const res: any = {}
    for (const k of ['setHeader', 'status', 'json']) res[k] = jest.fn().mockReturnValue(res)
    await __controllerStocks.in({ body: { id_cooperative: 5, items, campagne: 'A', annee: 2026 }, currentuser: { __id: 1, roles: [1] } } as any, res)
    return { status: res.status.mock.calls[0][0], corps: res.json.mock.calls[0]?.[0] }
}

beforeEach(() => {
    commit.mockReset(); rollback.mockReset()
    let h = 100
    m(Stocks).create.mockReset().mockResolvedValue(row({ id: 99 }))
    m(Configs).findOne.mockResolvedValue(row({ taux_change: 2800, commission_price: 0.1 }))
    m(Produits).findOne.mockResolvedValue(row({ produit: 'Maïs', id_unity: 3, id_category: 2, tva: 16 }))
    m(Unites).findOne.mockResolvedValue(row({ unity: 'kg' }))
    m(Cooperatives).findOne.mockResolvedValue(row({ taux_commission_vente: 10 }))
    m(Hasproducts).findOrCreate.mockResolvedValue([row({ qte: 1 }), true])
    m(Historiquesmembersstocks).create.mockReset().mockImplementation(async () => ({ id: ++h }))
    m(ProductionsParcelles).bulkCreate.mockReset().mockResolvedValue([])
    m(Parcelles).findAll.mockReset().mockResolvedValue([
        { id: 1, id_user: 42, code_parcelle: 'M42-PAR-001', superficie_ha: '1' }, { id: 2, id_user: 42, code_parcelle: 'M42-PAR-002', superficie_ha: '1' },
        { id: 9, id_user: 77, code_parcelle: 'M77-PAR-001', superficie_ha: '1' },
    ])
})

describe('controller.stocks.in - parcelles d’origine', () => {
    it('relie un produit à plusieurs parcelles, et une parcelle à plusieurs produits', async () => {
        const r = await livrer([item(7, 100, [{ id_parcelle: 1, qte: 70 }, { id_parcelle: 2, qte: 30 }]), item(8, 20, [{ id_parcelle: 1 }])])
        expect(r.status).toBe(200)
        const liens = m(ProductionsParcelles).bulkCreate.mock.calls[0][0]
        expect(liens.map((l: any) => [l.id_historique, l.id_produit, l.id_parcelle, l.qte])).toEqual([[101, 7, 1, 70], [101, 7, 2, 30], [102, 8, 1, 20]])
        expect(liens[0]).toMatchObject({ id_user: 42, id_cooperative: 5, id_unite: 3, campagne: 'A', annee: 2026 })
        expect(r.corps.data.produits[0].parcelles).toHaveLength(2)
        expect(commit).toHaveBeenCalledTimes(1)
    })
    it('refuse la parcelle d’un autre membre sans rien enregistrer', async () => {
        const r = await livrer([item(7, 100, [{ id_parcelle: 1 }]), item(8, 20, [{ id_parcelle: 9 }])])
        expect(r.status).toBe(406)
        expect(m(Stocks).create).not.toHaveBeenCalled()
    })
    it('annule toute la livraison si les liens ne peuvent pas être écrits', async () => {
        m(ProductionsParcelles).bulkCreate.mockRejectedValue(new Error('panne'))
        const r = await livrer([item(7, 100, [{ id_parcelle: 1 }])])
        expect(r.status).not.toBe(200)
        expect(commit).not.toHaveBeenCalled()
        expect(rollback).toHaveBeenCalledTimes(1)
    })
    it('accepte encore une livraison sans parcelle (application mobile non mise à jour)', async () => {
        expect((await livrer([item(7, 100)])).status).toBe(200)
        expect(m(Parcelles).findAll).not.toHaveBeenCalled()
        expect(m(ProductionsParcelles).bulkCreate).not.toHaveBeenCalled()
    })
})
