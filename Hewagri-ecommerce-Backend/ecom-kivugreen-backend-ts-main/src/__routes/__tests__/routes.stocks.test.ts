/**
 * Test de câblage (pas de logique métier - déjà couverte par
 * controller.stocks.test.ts) : vérifie que les transitions de statut de
 * paiement KivuGreen-HewAgri sont réservées platformAdminOnly (rôles 1/2) -
 * JAMAIS la coopérative elle-même (rôles 3/4/5), qui ne fait que consulter
 * via GET /cooperatives/cooperative/:id/synthese-financiere.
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
  class M {}
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), findOrCreate: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.categories', () => ({ Categories: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.typelivraison', () => ({ Typelivraisons: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { calcProductPrice: jest.fn() } }));

import { __routesStocks } from '../routes.stocks';
import { Historiquesmembersstocks } from '../../__models/model.histories';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/stocks', __routesStocks);
  return app;
}

const asUser = (currentuser: Record<string, any>) => JSON.stringify(currentuser);

describe("routes.stocks.ts - statut de paiement KivuGreen-HewAgri (platformAdminOnly)", () => {
  const CAS: Array<[string, string]> = [
    ['put', '/stocks/historique/1/validerqualitekivugreen'],
    ['put', '/stocks/historique/1/payerkivugreen'],
  ];

  it.each(CAS)('%s %s : 403 un manager de coopérative (rôle 3)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [3], id_cooperative: 1 }))
      .send({});

    expect(res.status).toBe(403);
  });

  it.each(CAS)('%s %s : 403 un agent/livreur (rôle 4)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [4] }))
      .send({});

    expect(res.status).toBe(403);
  });

  it.each(CAS)('%s %s : PAS 403 pour un admin plateforme (rôle 2)', async (methode, chemin) => {
    (Historiquesmembersstocks as any).findOne.mockResolvedValue(null);
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [2] }))
      .send({});

    expect(res.status).not.toBe(403);
  });

  it.each(CAS)('%s %s : PAS 403 pour le super_admin (rôle 1)', async (methode, chemin) => {
    (Historiquesmembersstocks as any).findOne.mockResolvedValue(null);
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [1] }))
      .send({});

    expect(res.status).not.toBe(403);
  });
});
