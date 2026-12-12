/**
 * Test de CÂBLAGE (pas de logique métier - déjà couverte par
 * controller.produits.test.ts) : vérifie que la création/modification/
 * suppression de produits, catégories et sous-catégories est bien
 * réservée au super_admin.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), findAndCountAll: jest.fn(), create: jest.fn(), update: jest.fn(), destroy: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.categories', () => ({ Categories: mockModel() }));
jest.mock('../../__models/model.souscategories', () => ({ Souscategories: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__services/services.images', () => ({ ServiceImage: { onUploadImage: jest.fn() } }));
jest.mock('../../__middlewares/middleware.fileupload', () => ({
  fileUploadMiddlewares: { product: [(req: any, res: any, next: any) => next()] },
}));

import { __routesProduits } from '../routes.produits';
import { __routesCategories } from '../routes.categories';
import { __routesSouscategories } from '../routes.souscategories';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/produits', __routesProduits);
  app.use('/categories', __routesCategories);
  app.use('/souscategories', __routesSouscategories);
  return app;
}

function asUser(currentuser: Record<string, any>) {
  return JSON.stringify(currentuser);
}

describe('routes.produits.ts / routes.categories.ts / routes.souscategories.ts - câblage super_admin', () => {
  const CAS: Array<[string, string]> = [
    ['post', '/produits/produit/add'],
    ['put', '/produits/produit/1'],
    ['delete', '/produits/produit/1'],
    ['post', '/categories/categorie/add'],
    ['put', '/categories/categorie/1'],
    ['delete', '/categories/categorie/1'],
    ['post', '/souscategories/souscategorie/add'],
    ['put', '/souscategories/souscategorie/1'],
    ['delete', '/souscategories/souscategorie/1'],
  ];

  it.each(CAS)('%s %s : 403 un admin (rôle 2)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [2] }))
      .send({});

    expect(res.status).toBe(403);
  });

  it.each(CAS)('%s %s : 403 un manager (rôle 3)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [3] }))
      .send({});

    expect(res.status).toBe(403);
  });

  it.each(CAS)('%s %s : PAS 403 pour le super_admin (rôle 1)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [1] }))
      .send({});

    expect(res.status).not.toBe(403);
  });

  it('GET /produits/list reste accessible sans rôle de gestion (public, usage marketplace/production)', async () => {
    const res = await request(buildApp()).get('/produits/list');
    expect(res.status).not.toBe(403);
  });
});
