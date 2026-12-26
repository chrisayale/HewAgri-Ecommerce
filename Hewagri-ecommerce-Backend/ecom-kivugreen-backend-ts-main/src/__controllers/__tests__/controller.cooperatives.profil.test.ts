jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => { class M { static belongsTo = jest.fn(); static belongsToMany = jest.fn(); static hasMany = jest.fn(); static hasOne = jest.fn(); static findOne = jest.fn() } return M }) } }))
import { Cooperatives } from '../../__models/model.cooperatives'
import { Provinces } from '../../__models/model.provinces'
import { Territoires } from '../../__models/model.territoires'
import { __controllerCooperatives } from '../controller.cooperatives'

const completer = async (enBase: any, body: any) => {
    const coop: any = Object.assign(Object.create((Cooperatives as any).prototype), { toJSON: () => enBase, update: jest.fn() });
    (Cooperatives as any).findOne = jest.fn().mockResolvedValue(coop);
    (Provinces as any).findOne = jest.fn(async ({ where }: any) => (where.id === 13 ? { id: 13 } : null));
    (Territoires as any).findOne = jest.fn(async ({ where }: any) => (where.id === 5 && where.idprovince === 13 ? { id: 5 } : null))
    const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), send: jest.fn().mockReturnThis() }
    await __controllerCooperatives.completerProfil({ params: { idcooperative: '1' }, body } as any, res)
    return { statut: res.status.mock.calls[0][0], maj: coop.update.mock.calls[0]?.[0] }
}

describe('profil complété par la coopérative', () => {
    it('enregistre lieu, position, banque et parcelles manquants', async () => {
        const r = await completer({}, { id_province: 13, id_territoire: 5, coordonnees_gps: '-1.4012341, 28.8123', comptes_bancaires: [{ banque: ' Rawbank ', numero_compte: '001', nom_compte: 'Coop', autre: 'x' }], a_parcelles_communautaires: true, parcelles_communautaires: [{ code_parcelle: 'A', superficie_ha: 2.5 }] })
        expect(r.statut).toBe(200)
        expect(r.maj).toMatchObject({ id_province: 13, id_territoire: 5, coordonnees_gps: '-1.401234,28.812300', comptes_bancaires: [{ banque: 'Rawbank', numero_compte: '001', nom_compte: 'Coop' }], a_parcelles_communautaires: true })
        expect(r.maj.comptes_bancaires[0]).not.toHaveProperty('autre')
    })
    it('ajoute le territoire manquant sans changer la province', async () => {
        expect((await completer({ id_province: 13 }, { id_territoire: 5 })).maj).toEqual({ id_province: 13, id_territoire: 5 })
    })
    it.each([
        ['province déjà enregistrée', { id_province: 13 }, { id_province: 12 }], ['territoire déjà enregistré', { id_province: 13, id_territoire: 5 }, { id_territoire: 6 }],
        ["territoire d'une autre province", {}, { id_province: 13, id_territoire: 9 }], ['province inconnue', {}, { id_province: 99 }], ['territoire sans province', {}, { id_territoire: 5 }],
        ['banque déjà enregistrée', { comptes_bancaires: '[{"banque":"A"}]' }, { comptes_bancaires: [{ banque: 'B', numero_compte: '1', nom_compte: 'x' }] }], ['compte bancaire incomplet', {}, { comptes_bancaires: [{ banque: 'B' }] }],
        ['Mobile Money déjà enregistré', { mobile_money: [{ numero: '1' }] }, { mobile_money: [{ operateur: 'M-Pesa', numero: '1', nom_compte: 'x' }] }],
        ['position hors du pays', {}, { coordonnees_gps: '48.85,2.35' }], ['position illisible', {}, { coordonnees_gps: '-1.4' }], ['parcelle sans surface', {}, { a_parcelles_communautaires: true, parcelles_communautaires: [{ code_parcelle: 'A', superficie_ha: 0 }] }],
    ])('refuse : %s', async (_t, base, body) => { const r = await completer(base, body); expect(r.statut).toBe(406); expect(r.maj).toBeUndefined() })
})
