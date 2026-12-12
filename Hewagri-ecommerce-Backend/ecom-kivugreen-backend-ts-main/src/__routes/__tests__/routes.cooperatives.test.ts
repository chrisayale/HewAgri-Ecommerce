/**
 * Test de CÂBLAGE (pas de logique métier - déjà couverte par
 * controller.cooperatives.test.ts) : monte le VRAI routeur
 * __routesCooperatives avec supertest, pour vérifier que la création
 * directe, la mise à jour, la suppression et la validation/rejet d'une
 * coopérative sont effectivement réservées au super_admin (rôle 1), et que
 * demande()/verifierPin() restent accessibles sans ce rôle - voir
 * controller.cooperatives.ts.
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
  class M { static scope = jest.fn(() => M); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), findAndCountAll: jest.fn(), create: jest.fn(), findByPk: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: {} }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: {} }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }));
jest.mock('../../__models/model.dossierscredit', () => ({ DossiersCredit: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: {} }));
jest.mock('../../__services/services.images', () => ({ ServiceImage: { onUploadImage: jest.fn() } }));
// Middleware réel (multer) non pertinent ici - on teste le câblage des
// gardes de rôle, pas l'upload de fichiers.
jest.mock('../../__middlewares/middleware.fileupload', () => ({
  fileUploadMiddlewares: { cooperative: [(req: any, res: any, next: any) => next()] },
}));

import { __routesCooperatives } from '../routes.cooperatives';
import { Cooperatives } from '../../__models/model.cooperatives';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/cooperatives', __routesCooperatives);
  return app;
}

function asUser(currentuser: Record<string, any>) {
  return JSON.stringify(currentuser);
}

describe('routes.cooperatives.ts - câblage super_admin (création/validation)', () => {
  beforeEach(() => {
    ((Cooperatives as any).findOne as jest.Mock).mockReset();
  });

  describe('réservé au super_admin (superAdminOnly)', () => {
    const CAS: Array<[string, string]> = [
      ['post', '/cooperatives/cooperative/add'],
      ['put', '/cooperatives/cooperative/1'],
      ['delete', '/cooperatives/cooperative/1'],
      ['put', '/cooperatives/cooperative/1/valider'],
      ['put', '/cooperatives/cooperative/1/rejeter'],
      ['put', '/cooperatives/cooperative/1/desactiver'],
      ['post', '/cooperatives/cooperative/1/pos-access'],
      ['get', '/cooperatives/cooperative/1/dashboard'],
    ];

    it.each(CAS)('%s %s : 403 un admin (rôle 2), pas seulement les rôles inférieurs', async (methode, chemin) => {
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
  });

  describe('POST /cooperatives/cooperative/demande', () => {
    it('accessible à un client (rôle 5) - crée toujours en_attente côté contrôleur', async () => {
      (Cooperatives as any).create.mockResolvedValue({ toJSON: () => ({ id: 1, statut: 'en_attente' }) });
      const res = await request(buildApp())
        .post('/cooperatives/cooperative/demande')
        .set('x-test-currentuser', asUser({ __id: 9, roles: [5] }))
        .send({ cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: [{ operateur: 'Orange Money', numero: '+243800000000', nom_compte: 'Coop A' }] });

      expect(res.status).not.toBe(403);
      expect((Cooperatives as any).create.mock.calls[0][0].statut).toBe('en_attente');
    });
  });

  describe('POST /cooperatives/cooperative/verifierpin', () => {
    it('accessible sans rôle de gestion (route publique en production, whitelistée dans middleware.cookies.ts)', async () => {
      (Cooperatives as any).findOne.mockResolvedValue(null);
      const res = await request(buildApp())
        .post('/cooperatives/cooperative/verifierpin')
        .send({ id_cooperative: 1, pin: '1234' });

      expect(res.status).not.toBe(403);
    });
  });
});
