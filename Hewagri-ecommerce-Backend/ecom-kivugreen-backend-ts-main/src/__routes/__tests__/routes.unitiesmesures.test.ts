/**
 * Unités de mesure (routes.unitiesmesures.ts) :
 * - ajout / modification / suppression réservés à l'admin plateforme ;
 * - /list?stats=1 : utilisations de chaque unité (produits, stock, commandes,
 *   historique, fiches produit) ; /list sans paramètre garde { count, rows } ;
 * - contrôles : équivalence > 0 (0 était refusé sans message, une chaîne
 *   « 0,5 » acceptée telle quelle), code unique, kilogramme protégé,
 *   suppression refusée si l'unité est utilisée.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
jest.mock('../../__models/model.unitemesures', () => ({
  Unites: { findAndCountAll: jest.fn(), findAll: jest.fn(), findOne: jest.fn(), create: jest.fn(), update: jest.fn(), destroy: jest.fn() },
}));
jest.mock('../../__models/model.produits', () => ({ Produits: { findAll: jest.fn() } }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: { findAll: jest.fn() } }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: { findAll: jest.fn() } }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: { findAll: jest.fn() } }));

import { Unites } from '../../__models/model.unitemesures';
import { Produits } from '../../__models/model.produits';
import { Hasproducts } from '../../__models/model.hasproducts';
import { Commandes } from '../../__models/model.commandes';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { __rouetesUnities } from '../routes.unitiesmesures';

const U = Unites as any;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/unities', __rouetesUnities);
  return app;
}
const admin = JSON.stringify({ __id: 1, roles: [1] });
const client = JSON.stringify({ __id: 9, roles: [5] });

const UNITES = [
  { id: 1, unity: 'kg', description: 'Kilogramme', equival_kgs: 1 },
  { id: 4, unity: 'sac', description: 'Sac (50kg)', equival_kgs: 50 },
  { id: 9, unity: 'botte', description: 'Botte', equival_kgs: 2 },
];

beforeEach(() => {
  jest.clearAllMocks();
  U.findAndCountAll.mockResolvedValue({ count: 3, rows: UNITES });
  U.findAll.mockResolvedValue(UNITES);
  U.findOne.mockImplementation(async ({ where }: any) => UNITES.find((u) => String(u.id) === String(where.id)) ?? null);
  (Produits as any).findAll.mockImplementation(async (o: any) =>
    o.attributes[0] === 'unite_mesure' ? [{ unite_mesure: 'Sac', n: '3' }, { unite_mesure: 'kg', n: '5' }] : [{ id_unity: 1, n: '7' }, { id_unity: 4, n: '2' }]);
  (Hasproducts as any).findAll.mockResolvedValue([{ TblEcomUnitesmesureId: 4, n: '6', s: '120' }]);
  (Commandes as any).findAll.mockResolvedValue([{ id_unity: 1, n: '11' }]);
  (Historiquesmembersstocks as any).findAll.mockResolvedValue([]);
});

describe('routes.unitiesmesures.ts', () => {
  it("403 pour un non-administrateur qui ajoute, modifie ou supprime", async () => {
    const app = buildApp();
    const r1 = await request(app).post('/unities/unity/add').set('x-test-currentuser', client).send({ unity: 'x', description: 'y', equival_kgs: 1 });
    const r2 = await request(app).put('/unities/unity/4').set('x-test-currentuser', client).send({ unity: 'x', description: 'y', equival_kgs: 1 });
    const r3 = await request(app).delete('/unities/unity/9').set('x-test-currentuser', client);
    expect([r1.status, r2.status, r3.status]).toEqual([403, 403, 403]);
  });

  it('/list sans paramètre garde { count, rows }', async () => {
    const res = await request(buildApp()).get('/unities/list').set('x-test-currentuser', client);
    expect(res.body.data).toEqual({ count: 3, rows: UNITES });
    expect((Produits as any).findAll).not.toHaveBeenCalled();
  });

  it('/list?stats=1 : utilisations par unité', async () => {
    const res = await request(buildApp()).get('/unities/list?stats=1').set('x-test-currentuser', client);
    const parId = Object.fromEntries(res.body.data.rows.map((r: any) => [r.id, r.usage]));
    expect(parId[1]).toMatchObject({ produits: 7, commandes: 11, lignes_stock: 0, fiches_produit: 5, total: 18 });
    expect(parId[4]).toMatchObject({ produits: 2, lignes_stock: 6, quantite_stock: 120, fiches_produit: 3, total: 8 });
    expect(parId[9]).toMatchObject({ total: 0 });
  });

  it("contrôle l'équivalence et le code", async () => {
    const app = buildApp();
    const zero = await request(app).post('/unities/unity/add').set('x-test-currentuser', admin).send({ unity: 'pincée', description: 'p', equival_kgs: 0 });
    const doublon = await request(app).post('/unities/unity/add').set('x-test-currentuser', admin).send({ unity: ' SAC ', description: 'autre', equival_kgs: 25 });
    expect([zero.status, doublon.status]).toEqual([406, 409]);
    U.create.mockResolvedValue({ id: 10 });
    const ok = await request(app).post('/unities/unity/add').set('x-test-currentuser', admin).send({ unity: 'quintal', description: ' Quintal  (100 kg) ', equival_kgs: '100' });
    expect(ok.status).toBe(200);
    expect(U.create).toHaveBeenCalledWith({ unity: 'quintal', description: 'Quintal (100 kg)', equival_kgs: 100 });
    const virgule = await request(app).put('/unities/unity/9').set('x-test-currentuser', admin).send({ unity: 'botte', description: 'Botte', equival_kgs: '0,5' });
    expect(virgule.status).toBe(200);
    expect(U.update).toHaveBeenCalledWith({ unity: 'botte', description: 'Botte', equival_kgs: 0.5 }, { where: { id: '9' } });
  });

  it('protège le kilogramme (équivalence, code, suppression)', async () => {
    const app = buildApp();
    const eq = await request(app).put('/unities/unity/1').set('x-test-currentuser', admin).send({ unity: 'kg', description: 'Kilogramme', equival_kgs: 2 });
    const code = await request(app).put('/unities/unity/1').set('x-test-currentuser', admin).send({ unity: 'kilo', description: 'Kilogramme', equival_kgs: 1 });
    const del = await request(app).delete('/unities/unity/1').set('x-test-currentuser', admin);
    expect([eq.status, code.status, del.status]).toEqual([406, 406, 409]);
    expect(U.update).not.toHaveBeenCalled();
    expect(U.destroy).not.toHaveBeenCalled();
  });

  it('refuse de supprimer une unité utilisée, accepte sinon', async () => {
    const app = buildApp();
    const utilisee = await request(app).delete('/unities/unity/4').set('x-test-currentuser', admin);
    expect(utilisee.status).toBe(409);
    expect(utilisee.body.data).toContain('2 produits');
    expect(utilisee.body.data).toContain('6 lignes de stock');
    const libre = await request(app).delete('/unities/unity/9').set('x-test-currentuser', admin);
    expect(libre.status).toBe(200);
    expect(U.destroy).toHaveBeenCalledWith({ where: { id: '9' } });
  });
});
