/**
 * SECURITY : PUT /configurations/configuration (commission_price - le taux
 * de commission KivuGreen-HewAgri appliqué à TOUTE la plateforme) n'avait
 * aucun contrôle de rôle - n'importe quel utilisateur authentifié pouvait le
 * modifier. Verrouillé au super_admin (voir routes.configurations.ts).
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

jest.mock('../../__models/model.configs', () => ({
  Configs: {
    upsert: jest.fn().mockResolvedValue([{ toJSON: () => ({ id: 1, taux_change: 2800, commission_price: 0.05 }) }]),
    findOne: jest.fn().mockResolvedValue({ id: 1, taux_change: 2800, commission_price: 0.05 }),
  },
}));

import { __routesConfigurations } from '../routes.configurations';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/configurations', __routesConfigurations);
  return app;
}

const asUser = (currentuser: Record<string, any>) => JSON.stringify(currentuser);

describe('routes.configurations.ts - commission_price réservé au super_admin', () => {
  it('403 pour un admin (rôle 2)', async () => {
    const res = await request(buildApp())
      .put('/configurations/configuration')
      .set('x-test-currentuser', asUser({ __id: 1, roles: [2] }))
      .send({ taux_change: 2800, commission_price: 10 });

    expect(res.status).toBe(403);
  });

  it('403 pour un manager de coopérative (rôle 3)', async () => {
    const res = await request(buildApp())
      .put('/configurations/configuration')
      .set('x-test-currentuser', asUser({ __id: 1, roles: [3], id_cooperative: 1 }))
      .send({ taux_change: 2800, commission_price: 10 });

    expect(res.status).toBe(403);
  });

  it('PAS 403 pour le super_admin (rôle 1)', async () => {
    const res = await request(buildApp())
      .put('/configurations/configuration')
      .set('x-test-currentuser', asUser({ __id: 1, roles: [1] }))
      .send({ taux_change: 2800, commission_price: 10 });

    expect(res.status).not.toBe(403);
  });

  it('GET /get reste accessible sans rôle de gestion (lecture simple)', async () => {
    const res = await request(buildApp()).get('/configurations/get');
    expect(res.status).not.toBe(403);
  });
});
