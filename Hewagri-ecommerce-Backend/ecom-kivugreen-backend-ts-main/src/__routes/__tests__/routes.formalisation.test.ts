/**
 * Formalisation (routes.formalisation.ts) : accès par rôle, une demande en
 * cours à la fois, cycle de vie, document délivré validé d'office.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
jest.mock('../../__models/model.formalisation', () => ({
  DemandesFormalisation: { findAll: jest.fn(), findOne: jest.fn(), create: jest.fn() },
  AgentsGuichet: { findAll: jest.fn(), findOne: jest.fn(), create: jest.fn() },
}));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: { findAll: jest.fn(), findOne: jest.fn(), update: jest.fn() } }));
jest.mock('../../__models/model.users', () => ({ Users: { findAll: jest.fn(), findOne: jest.fn(), create: jest.fn() } }));
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: { findAll: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { count: jest.fn() } }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: { findAll: jest.fn() } }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: { findAll: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: { uploadfile: jest.fn(), addRoleToUser: jest.fn(), onSendSMS: jest.fn(() => Promise.resolve()) } }));
jest.mock('../../__middlewares/middleware.ratelimit', () => ({ limiterSignin: (_r: any, _s: any, n: any) => n() }));
jest.mock('../../__middlewares/middleware.fileupload', () => ({ fileUploadMiddlewares: { generic: [(req: any, _s: any, n: any) => { req.files = req.header('x-test-fichier') ? { fichier: { mimetype: 'application/pdf', name: 'rccm.pdf' } } : undefined; n(); }] } }));

import { DemandesFormalisation, AgentsGuichet } from '../../__models/model.formalisation';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Users } from '../../__models/model.users';
import { Services } from '../../__services/serives.all';
import { __routesFormalisation } from '../routes.formalisation';

const D = DemandesFormalisation as any, A = AgentsGuichet as any, C = Cooperatives as any, U = Users as any, S = Services as any;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/formalisation', __routesFormalisation);
  return app;
}
const superAdmin = JSON.stringify({ __id: 1, roles: [1] });
const manager = JSON.stringify({ __id: 30, roles: [3], id_cooperative: 7, cooperatives: [7] });
const agent = JSON.stringify({ __id: 90, roles: [9] });

function modele(valeurs: any) {
  const m: any = { ...valeurs };
  m.toJSON = () => ({ ...m, toJSON: undefined, update: undefined });
  m.update = jest.fn(async (v: any) => { Object.assign(m, v); return m; });
  return m;
}

beforeEach(() => {
  jest.clearAllMocks();
  U.findOne.mockResolvedValue({ nom: 'Kahindo', prenom: 'Awa', postnom: null });
  U.findAll.mockResolvedValue([]);
  A.findAll.mockResolvedValue([]);
  C.findAll.mockResolvedValue([]);
});

describe('routes.formalisation.ts', () => {
  it("l'espace Guichet est refusé sans compte agent actif, ouvert à un agent actif", async () => {
    const app = buildApp();
    A.findOne.mockResolvedValueOnce(null);
    expect((await request(app).get('/formalisation/demandes').set('x-test-currentuser', manager)).status).toBe(403);
    A.findOne.mockResolvedValueOnce({ toJSON: () => ({ TblEcomUserId: 90, statut: 'suspendu' }) });
    expect((await request(app).get('/formalisation/demandes').set('x-test-currentuser', agent)).status).toBe(403);
    A.findOne.mockResolvedValueOnce({ toJSON: () => ({ TblEcomUserId: 90, statut: 'actif', service: 'GUCE Goma' }) });
    D.findAll.mockResolvedValueOnce([{ id: 1, reference: 'GU-2026-000001', TblEcomCooperativeId: 7, statut: 'soumise', documents_demandes: ['rccm'] }]);
    C.findAll.mockResolvedValueOnce([{ id: 7, cooperative: 'Groupement des Producteurs de Masisi', sigle: 'GPM', documents: [] }]);
    const ok = await request(app).get('/formalisation/demandes?statut=actives').set('x-test-currentuser', agent);
    expect(ok.status).toBe(200);
    expect(ok.body.data.rows[0]).toMatchObject({ reference: 'GU-2026-000001', cooperative: { sigle: 'GPM' }, avancement: { total: 1, delivres: 0 } });
    expect(ok.body.data.compteurs.soumise).toBe(1);
  });

  it('une coopérative ne lance qu’une demande à la fois', async () => {
    const app = buildApp();
    C.findOne.mockResolvedValue(modele({ id: 7 }));
    D.findOne.mockResolvedValueOnce({ toJSON: () => ({ reference: 'GU-2026-000003' }) });
    const refus = await request(app).post('/formalisation/cooperative/7/demandes').set('x-test-currentuser', manager).send({ documents_demandes: ['rccm'] });
    expect(refus.status).toBe(409);
    expect(refus.body.data).toContain('GU-2026-000003');

    D.findOne.mockResolvedValueOnce(null);
    const cree = modele({ id: 4 });
    D.create.mockResolvedValueOnce(cree);
    const ok = await request(app).post('/formalisation/cooperative/7/demandes').set('x-test-currentuser', manager).send({ documents_demandes: ['rccm', 'id_nat'], forme_juridique_visee: 'scoops' });
    expect(ok.status).toBe(200);
    expect(D.create.mock.calls[0][0]).toMatchObject({ TblEcomCooperativeId: 7, documents_demandes: ['rccm', 'id_nat'], statut: 'soumise', demande_par: 30 });
    expect(cree.update).toHaveBeenCalledWith({ reference: 'GU-2026-000004' });
  });

  it("une autre coopérative ne voit pas les documents d'une coopérative", async () => {
    const res = await request(buildApp()).get('/formalisation/cooperative/8').set('x-test-currentuser', manager);
    expect(res.status).toBe(403);
  });

  it('cycle Guichet : prise en charge, document délivré validé, terminer rend la coopérative formelle', async () => {
    const app = buildApp();
    A.findOne.mockResolvedValue({ toJSON: () => ({ TblEcomUserId: 90, statut: 'actif' }) });
    const demande = modele({ id: 4, reference: 'GU-2026-000004', TblEcomCooperativeId: 7, statut: 'soumise', documents_demandes: ['rccm'], forme_juridique_visee: 'scoops', historique: [] });
    D.findOne.mockResolvedValue(demande);

    expect((await request(app).put('/formalisation/demandes/4/terminer').set('x-test-currentuser', agent)).status).toBe(409);
    const pris = await request(app).put('/formalisation/demandes/4/prendre-en-charge').set('x-test-currentuser', agent);
    expect(pris.status).toBe(200);
    expect(demande.statut).toBe('en_cours');
    expect(demande.agent_id).toBe(90);

    const coop = modele({ id: 7, documents: [], forme_juridique: null });
    C.findOne.mockResolvedValue(coop);
    S.uploadfile.mockResolvedValue({ code: 200, data: { fullpath: '__assets/as_docs/fichier-1.pdf' } });
    expect((await request(app).post('/formalisation/demandes/4/documents').set('x-test-currentuser', agent).send({ categorie: 'id_nat' }).set('x-test-fichier', '1')).status).toBe(406);
    const livre = await request(app).post('/formalisation/demandes/4/documents').set('x-test-currentuser', agent).set('x-test-fichier', '1').send({ categorie: 'rccm', numero: 'CD/GOM/RCCM/26-A-01' });
    expect(livre.status).toBe(200);
    expect(coop.documents[0]).toMatchObject({ categorie: 'rccm', statut: 'valide', source: 'guichet', demande_reference: 'GU-2026-000004', numero: 'CD/GOM/RCCM/26-A-01', verifie_par: 90 });

    const fin = await request(app).put('/formalisation/demandes/4/terminer').set('x-test-currentuser', agent);
    expect(fin.status).toBe(200);
    expect(demande.statut).toBe('completee');
    expect(C.update).toHaveBeenCalledWith({ isformel: 1, forme_juridique: 'scoops' }, { where: { id: 7 } });
    expect(demande.historique.map((h: any) => h.action)).toEqual(['prendre_en_charge', 'delivrer', 'terminer']);
  });

  it("vérification des documents : réservée à l'administration, motif exigé au rejet", async () => {
    const app = buildApp();
    expect((await request(app).put('/formalisation/documents/7/u-1').set('x-test-currentuser', manager).send({ decision: 'valide' })).status).toBe(403);
    const coop = modele({ id: 7, documents: [{ id: 'u-1', categorie: 'statuts', fichier: 'a.pdf', statut: 'en_attente' }] });
    C.findOne.mockResolvedValue(coop);
    expect((await request(app).put('/formalisation/documents/7/u-1').set('x-test-currentuser', superAdmin).send({ decision: 'rejete' })).status).toBe(406);
    const ok = await request(app).put('/formalisation/documents/7/u-1').set('x-test-currentuser', superAdmin).send({ decision: 'valide' });
    expect(ok.status).toBe(200);
    expect(coop.documents[0]).toMatchObject({ statut: 'valide', verifie_par: 1 });
  });

  it("création d'un compte agent : super-admin seulement, téléphone déjà utilisé refusé", async () => {
    const app = buildApp();
    const admin = JSON.stringify({ __id: 2, roles: [2] });
    const corps = { nom: 'Mbuyi', phone: '0990000001', service: 'Guichet unique - Goma' };
    expect((await request(app).post('/formalisation/agents').set('x-test-currentuser', admin).send(corps)).status).toBe(403);
    U.findOne.mockResolvedValueOnce({ id: 5 });
    expect((await request(app).post('/formalisation/agents').set('x-test-currentuser', superAdmin).send(corps)).status).toBe(409);
    U.findOne.mockResolvedValueOnce(null);
    U.create.mockResolvedValueOnce({ id: 91 });
    A.create.mockResolvedValueOnce({ toJSON: () => ({ id: 1, TblEcomUserId: 91, service: corps.service, statut: 'actif' }) });
    const ok = await request(app).post('/formalisation/agents').set('x-test-currentuser', superAdmin).send(corps);
    expect(ok.status).toBe(200);
    expect(S.addRoleToUser.mock.calls[0][0].inputs).toEqual({ idroles: [9], iduser: 91 });
    expect(S.onSendSMS).toHaveBeenCalledTimes(1);
  });
});
