/**
 * Test de CÂBLAGE (pas de logique métier - déjà couverte par
 * middleware.cooperativeIsolation.test.ts et controller.*.test.ts) : monte
 * le VRAI routeur __routesCredits avec supertest, pour vérifier que chaque
 * endpoint de préparation bancaire a effectivement le bon middleware
 * d'autorisation attaché au bon chemin. Les tests unitaires des
 * contrôleurs appellent les fonctions directement et ne peuvent PAS
 * détecter une route mal câblée (mauvais middleware, mauvais ordre, oublié).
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
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.parcelles', () => ({ Parcelles: mockModel() }));
jest.mock('../../__models/model.dossierscredit', () => ({ DossiersCredit: mockModel() }));
jest.mock('../../__models/model.banks', () => ({ Banks: mockModel() }));
jest.mock('../../__helpers/helper.kivugreenRapport', () => {
  const actual = jest.requireActual('../../__helpers/helper.kivugreenRapport');
  return { ...actual, genererDossier: jest.fn().mockResolvedValue({ reference: 'X', score: 1, classe: 'A', empreinte: 'Y', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' }) };
});

import { __routesCredits } from '../routes.credits';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Credits } from '../../__models/model.credits';

// Stub d'authentification : remplace accessValidator (déjà testé séparément
// dans middleware.accessvalidator.test.ts) par un en-tête de test qui pose
// directement req.currentuser, pour isoler ce qu'on veut vérifier ici :
// le câblage des middlewares d'ISOLATION sur routes.credits.ts.
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/credits', __routesCredits);
  return app;
}

function asUser(currentuser: Record<string, any>) {
  return JSON.stringify(currentuser);
}

describe('routes.credits.ts - câblage des endpoints de préparation bancaire', () => {
  beforeEach(() => {
    (Hasmembers.findOne as jest.Mock).mockReset();
  });

  describe('routes scoping un membre (financialMemberAccess)', () => {
    const CAS: Array<[string, string]> = [
      ['get', '/credits/historique/membre/7'],
      ['get', '/credits/dossier/membre/7'],
      ['post', '/credits/dossier/membre/7/generer'],
    ];

    it.each(CAS)('%s %s : 403 un agent (rôle 4) de la même coopérative consultant un AUTRE membre', async (methode, chemin) => {
      (Hasmembers.findOne as jest.Mock).mockResolvedValue({ TblEcomUserId: 7, TblEcomCooperativeId: 5 });
      const res = await (request(buildApp()) as any)[methode](chemin)
        .set('x-test-currentuser', asUser({ __id: 2, roles: [4], id_cooperative: 5 }))
        .send({ format: 'json', completion: {} });

      expect(res.status).toBe(403);
    });

    it.each(CAS)('%s %s : PAS 403 quand le membre consulte ses PROPRES données (self-access)', async (methode, chemin) => {
      const res = await (request(buildApp()) as any)[methode](chemin)
        .set('x-test-currentuser', asUser({ __id: 7, roles: [5] }))
        .send({ format: 'json', completion: {} });

      expect(res.status).not.toBe(403);
      expect(Hasmembers.findOne).not.toHaveBeenCalled();
    });
  });

  describe('routes scoping une coopérative (requireManagementRole + ownCooperativeParam)', () => {
    const CAS: Array<[string, string]> = [
      ['get', '/credits/historique/cooperative/5'],
      ['get', '/credits/gouvernance/cooperative/5'],
      ['get', '/credits/dossier/cooperative/5'],
      ['post', '/credits/dossier/cooperative/5/generer'],
    ];

    it.each(CAS)('%s %s : 403 un agent (rôle 4) même de la bonne coopérative (pas un rôle de gestion)', async (methode, chemin) => {
      const res = await (request(buildApp()) as any)[methode](chemin)
        .set('x-test-currentuser', asUser({ __id: 2, roles: [4], id_cooperative: 5 }))
        .send({ format: 'json', completion: {} });

      expect(res.status).toBe(403);
    });

    it.each(CAS)('%s %s : 403 un manager (rôle 3) d\'une AUTRE coopérative', async (methode, chemin) => {
      const res = await (request(buildApp()) as any)[methode](chemin)
        .set('x-test-currentuser', asUser({ __id: 2, roles: [3], id_cooperative: 9 }))
        .send({ format: 'json', completion: {} });

      expect(res.status).toBe(403);
    });

    it.each(CAS)('%s %s : PAS 403 un manager (rôle 3) de SA PROPRE coopérative', async (methode, chemin) => {
      const res = await (request(buildApp()) as any)[methode](chemin)
        .set('x-test-currentuser', asUser({ __id: 2, roles: [3], id_cooperative: 5 }))
        .send({ format: 'json', completion: {} });

      expect(res.status).not.toBe(403);
    });
  });

  describe('GET /credits/dossier/verifier', () => {
    it('ne requiert aucun rôle de gestion ni currentuser (volontairement public ici - whitelisté au niveau accessValidator en production)', async () => {
      const res = await request(buildApp()).get('/credits/dossier/verifier?ref=X&h=Y');
      // Pas de currentuser du tout (aucun en-tête de test) : aucune des
      // routes ci-dessus ne passerait, celle-ci doit répondre normalement
      // (200 avec {valide:false} par défaut faute de mock DossiersCredit).
      expect(res.status).toBe(200);
    });
  });

  describe('GET /credits/list et /credits/bystatus/:status - isolation (listFilter, régression)', () => {
    beforeEach(() => {
      (Credits as any).belongsTo = jest.fn();
      (Credits.findAll as jest.Mock).mockReset().mockResolvedValue([]);
      (Credits as any).findAndCountAll = jest.fn().mockResolvedValue({ rows: [], count: 0 });
    });

    it("/list : un manager (rôle 3) ne voit QUE sa propre coopérative (req.cooperativeFilter appliqué)", async () => {
      await request(buildApp())
        .get('/credits/list')
        .set('x-test-currentuser', asUser({ __id: 1, roles: [3], id_cooperative: 5 }));

      const where = (Credits.findAll as jest.Mock).mock.calls[0][0].where;
      expect(where.id_cooperative).toBe(5);
    });

    it('/list : le super_admin voit TOUTES les coopératives (pas de filtre)', async () => {
      await request(buildApp())
        .get('/credits/list')
        .set('x-test-currentuser', asUser({ __id: 1, roles: [1] }));

      const where = (Credits.findAll as jest.Mock).mock.calls[0][0].where;
      expect(where.id_cooperative).toBeUndefined();
    });

    it("/bystatus/:status : scoping à la coopérative de l'appelant (rôle 3)", async () => {
      await request(buildApp())
        .get('/credits/bystatus/0')
        .set('x-test-currentuser', asUser({ __id: 1, roles: [3], id_cooperative: 5 }));

      const where = ((Credits as any).findAndCountAll as jest.Mock).mock.calls[0][0].where;
      expect(where.id_cooperative).toBe(5);
      expect(where.status).toBe('0');
    });
  });
});
