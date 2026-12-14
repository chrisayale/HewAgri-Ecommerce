/**
 * Test de câblage (pas de logique métier - déjà couverte par
 * controller.cartesmembres.test.ts) : la carte membre PVC engage un
 * paiement FlexPay, donc réservée requireManagementRole (rôles 1/2/3) -
 * jamais un agent/livreur (rôle 4) ou un client (rôle 5).
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M {}
  Object.assign(M, { findOne: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__services/services.payements', () => ({ Payements: { pay: jest.fn(), checkBrut: jest.fn() } }));

import { __routesCartesMembres } from '../routes.cartesmembres';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/cartesmembres', __routesCartesMembres);
  return app;
}

function asUser(currentuser: Record<string, any>) {
  return JSON.stringify(currentuser);
}

describe('routes.cartesmembres.ts - câblage requireManagementRole', () => {
  const CAS: Array<[string, string]> = [
    ['get', '/cartesmembres/42/statut'],
    ['post', '/cartesmembres/commander'],
    ['get', '/cartesmembres/42/verifierpaiement'],
  ];

  it.each(CAS)('%s %s : 403 un agent/livreur (rôle 4)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [4], id_cooperative: 5 }))
      .send({});
    expect(res.status).toBe(403);
  });

  it.each(CAS)('%s %s : PAS 403 un manager (rôle 3)', async (methode, chemin) => {
    const res = await (request(buildApp()) as any)[methode](chemin)
      .set('x-test-currentuser', asUser({ __id: 1, roles: [3], id_cooperative: 5 }))
      .send({});
    expect(res.status).not.toBe(403);
  });
});
