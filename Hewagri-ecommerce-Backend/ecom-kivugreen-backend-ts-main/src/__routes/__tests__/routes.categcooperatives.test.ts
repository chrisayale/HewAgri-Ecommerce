/**
 * Catégories de coopératives (routes.categcooperatives.ts) :
 * - ajout / modification / suppression réservés à l'admin plateforme ;
 * - /list?stats=1 : tranche lue dans le libellé, coopératives par statut,
 *   membres déclarés et digitalisés, coopératives hors tranche avec suggestion ;
 * - /list sans paramètre garde sa forme { count, rows } (utilisée ailleurs) ;
 * - doublons de nom refusés, suppression refusée si des coopératives l'utilisent.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
jest.mock('../../__models/model.categscooperatives', () => ({
  Categoriescooperatives: { findAndCountAll: jest.fn(), findAll: jest.fn(), create: jest.fn(), update: jest.fn(), destroy: jest.fn() },
}));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: { findAll: jest.fn(), count: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findAll: jest.fn() } }));

import { Categoriescooperatives } from '../../__models/model.categscooperatives';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Hasmembers } from '../../__models/model.hasmembers';
import { trancheDepuisLibelle } from '../../__controllers/controller.categscoopec';
import { __routesCategcoope } from '../routes.categcooperatives';

const Cat = Categoriescooperatives as any;
const Coop = Cooperatives as any;
const Mem = Hasmembers as any;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/coopeccategs', __routesCategcoope);
  return app;
}
const admin = JSON.stringify({ __id: 1, roles: [1] });
const client = JSON.stringify({ __id: 9, roles: [5] });

const CATEGORIES = [
  { id: 3, category: 'Grande coopérative (UOP 1001 et plus)', description: 'g' },
  { id: 2, category: 'Moyenne coopérative (UOP 101-1000 membres)', description: 'm' },
  { id: 1, category: 'Petite coopérative (OP 2-100 membres)', description: 'p' },
];

beforeEach(() => {
  jest.clearAllMocks();
  Cat.findAndCountAll.mockResolvedValue({ count: 3, rows: CATEGORIES });
  Cat.findAll.mockResolvedValue(CATEGORIES);
  Coop.findAll.mockResolvedValue([
    { id: 10, cooperative: 'Coop A', sigle: 'CA', statut: 'active', id_category: 1, nombre_membres_declares: 80 },
    { id: 11, cooperative: 'Coop B', sigle: 'CB', statut: 'en_attente', id_category: 1, nombre_membres_declares: 450 },
    { id: 12, cooperative: 'Coop C', sigle: 'CC', statut: 'active', id_category: 2, nombre_membres_declares: null },
    { id: 13, cooperative: 'Coop D', sigle: 'CD', statut: 'active', id_category: null, nombre_membres_declares: 30 },
  ]);
  Mem.findAll.mockResolvedValue([{ TblEcomCooperativeId: 10, n: '25' }, { TblEcomCooperativeId: 12, n: '120' }]);
});

describe('trancheDepuisLibelle', () => {
  it('lit les intervalles et les tranches ouvertes', () => {
    expect(trancheDepuisLibelle('Petite coopérative (OP 2-100 membres)')).toEqual({ min: 2, max: 100 });
    expect(trancheDepuisLibelle('Moyenne coopérative (UOP 101-1000 membres)')).toEqual({ min: 101, max: 1000 });
    expect(trancheDepuisLibelle('Grande coopérative (UOP 1001 et plus)')).toEqual({ min: 1001, max: null });
    expect(trancheDepuisLibelle('Coopérative spéciale')).toBeNull();
  });
});

describe('routes.categcooperatives.ts', () => {
  it("403 pour un non-administrateur qui ajoute, modifie ou supprime", async () => {
    const app = buildApp();
    const r1 = await request(app).post('/coopeccategs/coopeccateg/add').set('x-test-currentuser', client).send({ category: 'X', description: 'Y' });
    const r2 = await request(app).put('/coopeccategs/coopeccateg/1').set('x-test-currentuser', client).send({ category: 'X', description: 'Y' });
    const r3 = await request(app).delete('/coopeccategs/coopeccateg/1').set('x-test-currentuser', client);
    expect([r1.status, r2.status, r3.status]).toEqual([403, 403, 403]);
    expect(Cat.create).not.toHaveBeenCalled();
  });

  it('/list sans paramètre garde la forme { count, rows }', async () => {
    const res = await request(buildApp()).get('/coopeccategs/list').set('x-test-currentuser', client);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ count: 3, rows: CATEGORIES });
    expect(Coop.findAll).not.toHaveBeenCalled();
  });

  it('/list?stats=1 : chiffres par catégorie, hors tranche et sans catégorie', async () => {
    const res = await request(buildApp()).get('/coopeccategs/list?stats=1').set('x-test-currentuser', client);
    expect(res.status).toBe(200);
    const { rows, sans_categorie, total_cooperatives } = res.body.data;
    expect(total_cooperatives).toBe(4);
    const petite = rows.find((r: any) => r.id === 1);
    expect(petite.tranche).toEqual({ min: 2, max: 100 });
    expect(petite.stats).toMatchObject({ cooperatives: 2, actives: 1, en_attente: 1, membres_declares: 530, membres_digitalises: 25, a_reclasser: 1 });
    // Coop B (450 membres déclarés) est hors tranche et devrait passer en « Moyenne ».
    expect(petite.cooperatives[0]).toMatchObject({ id: 11, hors_tranche: true, categorie_suggeree: { id: 2 } });
    // Sans effectif déclaré, on retient les membres digitalisés (120 → dans 101-1000).
    const moyenne = rows.find((r: any) => r.id === 2);
    expect(moyenne.stats).toMatchObject({ cooperatives: 1, membres_digitalises: 120, a_reclasser: 0 });
    expect(sans_categorie.stats.cooperatives).toBe(1);
    expect(sans_categorie.cooperatives[0]).toMatchObject({ id: 13, hors_tranche: false });
  });

  it('refuse un nom déjà utilisé (accents et casse ignorés)', async () => {
    const res = await request(buildApp()).post('/coopeccategs/coopeccateg/add').set('x-test-currentuser', admin)
      .send({ category: '  petite COOPERATIVE (OP 2-100 membres) ', description: 'doublon' });
    expect(res.status).toBe(409);
    expect(Cat.create).not.toHaveBeenCalled();
  });

  it('ajoute une catégorie au nom nettoyé', async () => {
    Cat.create.mockResolvedValue({ id: 4 });
    const res = await request(buildApp()).post('/coopeccategs/coopeccateg/add').set('x-test-currentuser', admin)
      .send({ category: '  Union   régionale (UOP 5000 et plus) ', description: 'Fédération' });
    expect(res.status).toBe(200);
    expect(Cat.create).toHaveBeenCalledWith({ category: 'Union régionale (UOP 5000 et plus)', description: 'Fédération' });
  });

  it('modifie : 404 si introuvable, 409 si le nom est pris par une autre', async () => {
    const app = buildApp();
    const r404 = await request(app).put('/coopeccategs/coopeccateg/99').set('x-test-currentuser', admin).send({ category: 'Z', description: 'z' });
    const r409 = await request(app).put('/coopeccategs/coopeccateg/1').set('x-test-currentuser', admin).send({ category: 'Grande coopérative (UOP 1001 et plus)', description: 'x' });
    const r200 = await request(app).put('/coopeccategs/coopeccateg/1').set('x-test-currentuser', admin).send({ category: 'Petite coopérative (OP 2-100 membres)', description: 'nouvelle description' });
    expect([r404.status, r409.status, r200.status]).toEqual([404, 409, 200]);
    expect(Cat.update).toHaveBeenCalledTimes(1);
  });

  it('refuse de supprimer une catégorie utilisée', async () => {
    Coop.count.mockResolvedValue(2);
    const res = await request(buildApp()).delete('/coopeccategs/coopeccateg/1').set('x-test-currentuser', admin);
    expect(res.status).toBe(409);
    expect(Cat.destroy).not.toHaveBeenCalled();
    Coop.count.mockResolvedValue(0);
    const ok = await request(buildApp()).delete('/coopeccategs/coopeccateg/1').set('x-test-currentuser', admin);
    expect(ok.status).toBe(200);
    expect(Cat.destroy).toHaveBeenCalledWith({ where: { id: '1' } });
  });
});
