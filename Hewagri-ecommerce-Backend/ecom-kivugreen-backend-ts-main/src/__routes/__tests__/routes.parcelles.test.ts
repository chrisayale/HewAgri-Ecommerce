/**
 * Parcelles (routes.parcelles.ts / controller.parcelles.ts) :
 * - accès : admin plateforme partout, coopérative pour ses membres, jamais un client ;
 * - surface calculée par le serveur depuis le contour GPS (helper.parcellesgeo.ts) ;
 * - code parcelle préfixé par le membre (unique dans toute la base).
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
const create = jest.fn(async (v: any) => ({ ...v, id: 99, toJSON() { return { ...v, id: 99 }; } }));
const findAll = jest.fn().mockResolvedValue([]);
const findByPk = jest.fn();
jest.mock('../../__models/model.parcelles', () => ({ Parcelles: { findAll: (...a: any[]) => findAll(...a), findOne: jest.fn().mockResolvedValue(null), findByPk: (...a: any[]) => findByPk(...a), count: jest.fn().mockResolvedValue(0), create: (v: any) => create(v) } }));
jest.mock('../../__models/model.users', () => ({ Users: { findByPk: jest.fn().mockResolvedValue({ id: 42 }) } }));
const hasmembre = jest.fn();
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findOne: (...a: any[]) => hasmembre(...a) } }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: {} }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: {} }));
jest.mock('../../__models/model.villages', () => ({ Villages: {} }));
const liens = jest.fn().mockResolvedValue([]);
const nbLiens = jest.fn().mockResolvedValue(0);
jest.mock('../../__models/model.productionsparcelles', () => ({ ProductionsParcelles: { findAll: (...a: any[]) => liens(...a), count: (...a: any[]) => nbLiens(...a) } }));
jest.mock('../../__models/model.produits', () => ({ Produits: { findAll: jest.fn().mockResolvedValue([{ id: 7, produit: 'Maïs' }]) } }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: { findAll: jest.fn().mockResolvedValue([{ id: 1, unity: 'kg' }]) } }));

import { __routesParcelles } from '../routes.parcelles';

function app() {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { const b = req.header('x-test-currentuser'); (req as any).currentuser = b ? JSON.parse(b) : undefined; next(); });
  a.use('/parcelles', __routesParcelles);
  return a;
}
const admin = JSON.stringify({ __id: 1, roles: [1] });
const agentCoop7 = JSON.stringify({ __id: 3, roles: [4], id_cooperative: 7 });
const client = JSON.stringify({ __id: 9, roles: [5] });

/** Carré de 100 m de côté près de Goma : 1 ha. */
const d = 100 / 111319.49;
const carre = [[-1.68, 29.22], [-1.68, 29.22 + d], [-1.68 + d, 29.22 + d], [-1.68 + d, 29.22]];

beforeEach(() => { findAll.mockClear(); create.mockClear(); hasmembre.mockReset(); findByPk.mockReset(); });

describe('routes.parcelles.ts', () => {
  it('liste : refusée à un client, limitée à sa coopérative pour un agent', async () => {
    expect((await request(app()).get('/parcelles/list').set('x-test-currentuser', client)).status).toBe(403);
    const r = await request(app()).get('/parcelles/list?id_cooperative=2').set('x-test-currentuser', agentCoop7);
    expect(r.status).toBe(200);
    expect(findAll.mock.calls[0][0].where.id_cooperative).toBe(7);
    expect(r.body.data.resume).toMatchObject({ parcelles: 0, surface_ha: 0 });
  });

  it("parcelles d'un membre : refusées si le membre n'est pas dans la coopérative", async () => {
    hasmembre.mockResolvedValue(null);
    expect((await request(app()).get('/parcelles/byuser/42').set('x-test-currentuser', agentCoop7)).status).toBe(403);
    hasmembre.mockResolvedValue({ id: 1 });
    expect((await request(app()).get('/parcelles/byuser/42').set('x-test-currentuser', agentCoop7)).status).toBe(200);
  });

  it('ajout : surface calculée depuis le contour (pas celle envoyée), code préfixé', async () => {
    hasmembre.mockResolvedValue({ id: 1 });
    const r = await request(app()).post('/parcelles/add').set('x-test-currentuser', agentCoop7)
      .send({ id_user: 42, code_parcelle: 'PAR-001', superficie_ha: 9, gps_polygone: carre, culture: 'mais', id_cooperative: 2 });
    expect(r.status).toBe(201);
    const v = create.mock.calls[0][0];
    expect(v.superficie_ha).toBeCloseTo(1, 2);
    expect(v.mode_mesure).toBe('polygone');
    expect(v.code_parcelle).toBe('M42-PAR-001');
    expect(v.id_cooperative).toBe(7);
    expect(r.body.data.gps_polygone).toHaveLength(4);
  });

  it('ajout : refuse un contour qui se croise', async () => {
    const [a, b, c, dd] = carre;
    const r = await request(app()).post('/parcelles/add').set('x-test-currentuser', admin).send({ id_user: 42, gps_polygone: [a, c, b, dd] });
    expect(r.status).toBe(406);
    expect(create).not.toHaveBeenCalled();
  });

  it('modification : une surface mesurée au GPS ne se corrige pas à la main', async () => {
    const update = jest.fn();
    findByPk.mockResolvedValue({ id: 5, id_user: 42, id_cooperative: 7, mode_mesure: 'polygone', update, toJSON() { return {}; } });
    const r = await request(app()).put('/parcelles/5').set('x-test-currentuser', admin).send({ superficie_ha: 3 });
    expect(r.status).toBe(406);
    expect(update).not.toHaveBeenCalled();
    expect((await request(app()).delete('/parcelles/5').set('x-test-currentuser', client)).status).toBe(403);
  });

  it('productions de chaque parcelle, limitées à la coopérative qui consulte', async () => {
    hasmembre.mockResolvedValue({ id: 1 });
    findAll.mockResolvedValueOnce([{ id: 5, id_user: 42 }]);
    liens.mockResolvedValueOnce([{ id_parcelle: 5, id_historique: 1, id_produit: 7, id_unite: 1, qte: '12.00' }]);
    const r = await request(app()).get('/parcelles/byuser/42').set('x-test-currentuser', agentCoop7);
    expect(r.body.data.rows[0].productions).toMatchObject([{ produit: 'Maïs', qte: 12, unite: 'kg' }]);
    expect(liens.mock.calls[0][0].where).toEqual({ id_parcelle: [5], id_cooperative: 7 });
  });

  it('suppression : refusée quand des productions livrées viennent de la parcelle', async () => {
    const destroy = jest.fn();
    findByPk.mockResolvedValue({ id: 5, id_user: 42, id_cooperative: 7, destroy });
    nbLiens.mockResolvedValueOnce(2);
    expect((await request(app()).delete('/parcelles/5').set('x-test-currentuser', admin)).status).toBe(409);
    expect(destroy).not.toHaveBeenCalled();
    expect((await request(app()).delete('/parcelles/5').set('x-test-currentuser', admin)).status).toBe(200);
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
