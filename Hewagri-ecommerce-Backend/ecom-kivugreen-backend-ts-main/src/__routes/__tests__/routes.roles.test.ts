/**
 * Rôles (routes.roles.ts / controller.roles.ts) :
 * - /list sans paramètre garde { rows, count } ; ?stats=1 réservé aux rôles
 *   1/2, avec titulaires, attributions récentes, aperçu et comptes sans rôle ;
 * - ajout : nom normalisé (minuscules, « _ »), doublon refusé, rôle supprimé
 *   restauré au lieu d'une erreur d'unicité ;
 * - rôles système (1 à 9) : nom figé, suppression refusée ;
 * - suppression refusée tant que des comptes ont le rôle.
 */
import express from 'express';
import request from 'supertest';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
jest.mock('../../__models/model.roles', () => ({ Roles: { findAndCountAll: jest.fn(), findOne: jest.fn(), create: jest.fn() } }));
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: { findAll: jest.fn(), count: jest.fn() } }));
jest.mock('../../__models/model.users', () => ({ Users: { findAll: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: {} }));

import { Roles } from '../../__models/model.roles';
import { Hasroles } from '../../__models/model.hasroles';
import { Users } from '../../__models/model.users';
import { __routesRoles } from '../routes.roles';
import { normaliserNomRole } from '../../__controllers/controller.roles';

const R = Roles as any, H = Hasroles as any, U = Users as any;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/roles', __routesRoles);
  return app;
}
const superAdmin = JSON.stringify({ __id: 1, roles: [1] });
const admin = JSON.stringify({ __id: 2, roles: [2] });
const manager = JSON.stringify({ __id: 3, roles: [3] });

const ROLES = [
  { id: 12, role: 'auditeur', description: 'Audit' },
  { id: 5, role: 'client', description: 'E-commerce client' },
  { id: 1, role: 'super_admin', description: 'Platform super administrator' },
];
const recent = new Date().toISOString();
const ancien = '2026-01-01T00:00:00.000Z';

beforeEach(() => {
  jest.clearAllMocks();
  R.findAndCountAll.mockResolvedValue({ count: 3, rows: ROLES });
  H.findAll.mockResolvedValue([
    { TblEcomUserId: 10, TblEcomRoleId: 1, createdAt: ancien },
    { TblEcomUserId: 10, TblEcomRoleId: 5, createdAt: recent },
    { TblEcomUserId: 11, TblEcomRoleId: 5, createdAt: ancien },
    { TblEcomUserId: 99, TblEcomRoleId: 5, createdAt: recent }, // compte supprimé : ignoré
  ]);
  U.findAll.mockImplementation(async (o: any) => o.where
    ? [{ id: 10, prenom: 'Awa', nom: 'Kahindo', postnom: null, avatar: null }, { id: 11, prenom: null, nom: null, postnom: null, avatar: null }]
    : [{ id: 10 }, { id: 11 }, { id: 12 }]);
});

describe('routes.roles.ts', () => {
  it('normalise les noms de rôle', () => {
    expect(normaliserNomRole('  Contrôleur Qualité ')).toBe('controleur_qualite');
    expect(normaliserNomRole('agent--terrain')).toBe('agent_terrain');
  });

  it('/list sans paramètre garde { rows, count }', async () => {
    const res = await request(buildApp()).get('/roles/list').set('x-test-currentuser', manager);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rows: ROLES, count: 3 });
    expect(H.findAll).not.toHaveBeenCalled();
  });

  it('/list?stats=1 refusé au manager, détaillé pour un admin', async () => {
    const app = buildApp();
    expect((await request(app).get('/roles/list?stats=1').set('x-test-currentuser', manager)).status).toBe(403);
    const res = await request(app).get('/roles/list?stats=1').set('x-test-currentuser', admin);
    expect(res.status).toBe(200);
    const parId = Object.fromEntries(res.body.data.rows.map((r: any) => [r.id, r]));
    expect(parId[5].stats).toMatchObject({ titulaires: 2, nouveaux_30j: 1, multi_roles: 1, derniere_attribution: recent });
    expect(parId[5].systeme).toBe(true);
    expect(parId[5].apercu.map((a: any) => a.nom)).toEqual(['Awa Kahindo', 'Compte n° 11']);
    expect(parId[12]).toMatchObject({ systeme: false, stats: { titulaires: 0, derniere_attribution: null }, apercu: [] });
    expect(res.body.data.comptes).toEqual({ total: 3, avec_role: 2, sans_role: 1, multi_roles: 1 });
  });

  it("ajout : réservé au super-admin, nom normalisé, doublon refusé, rôle supprimé restauré", async () => {
    const app = buildApp();
    expect((await request(app).post('/roles/role/add').set('x-test-currentuser', admin).send({ role: 'x_y_z', description: 'd' })).status).toBe(403);

    R.findOne.mockResolvedValueOnce(null);
    R.create.mockResolvedValue({ id: 10 });
    const ok = await request(app).post('/roles/role/add').set('x-test-currentuser', superAdmin).send({ role: 'Contrôleur Qualité', description: '  Contrôle  des lots ' });
    expect(ok.status).toBe(200);
    expect(R.create).toHaveBeenCalledWith({ role: 'controleur_qualite', description: 'Contrôle des lots' });

    R.findOne.mockResolvedValueOnce({ id: 12, role: 'auditeur', deletedAt: null });
    expect((await request(app).post('/roles/role/add').set('x-test-currentuser', superAdmin).send({ role: 'Auditeur', description: 'd' })).status).toBe(409);

    const supprime = { id: 12, role: 'stagiaire', deletedAt: ancien, restore: jest.fn(), update: jest.fn() };
    R.findOne.mockResolvedValueOnce(supprime);
    expect((await request(app).post('/roles/role/add').set('x-test-currentuser', superAdmin).send({ role: 'stagiaire', description: 'Stage' })).status).toBe(200);
    expect(supprime.restore).toHaveBeenCalled();
    expect(supprime.update).toHaveBeenCalledWith({ description: 'Stage' });

    expect((await request(app).post('/roles/role/add').set('x-test-currentuser', superAdmin).send({ role: 'ab', description: 'd' })).status).toBe(406);
  });

  it('rôle système : description modifiable, nom figé, suppression refusée', async () => {
    const app = buildApp();
    const client = { id: 5, role: 'client', update: jest.fn(), destroy: jest.fn() };
    R.findOne.mockResolvedValue(client);
    expect((await request(app).put('/roles/role/5').set('x-test-currentuser', superAdmin).send({ role: 'acheteur', description: 'x' })).status).toBe(406);
    expect((await request(app).put('/roles/role/5').set('x-test-currentuser', superAdmin).send({ role: 'client', description: 'Client e-commerce' })).status).toBe(200);
    expect(client.update).toHaveBeenCalledWith({ role: 'client', description: 'Client e-commerce' });
    expect((await request(app).delete('/roles/role/5').set('x-test-currentuser', superAdmin)).status).toBe(409);
    expect(client.destroy).not.toHaveBeenCalled();
  });

  it('suppression refusée tant que des comptes ont le rôle', async () => {
    const app = buildApp();
    const auditeur = { id: 12, role: 'auditeur', destroy: jest.fn() };
    R.findOne.mockResolvedValue(auditeur);
    H.count.mockResolvedValueOnce(2);
    const refus = await request(app).delete('/roles/role/12').set('x-test-currentuser', superAdmin);
    expect(refus.status).toBe(409);
    expect(refus.body.data).toContain('2 comptes');
    H.count.mockResolvedValueOnce(0);
    expect((await request(app).delete('/roles/role/12').set('x-test-currentuser', superAdmin)).status).toBe(200);
    expect(auditeur.destroy).toHaveBeenCalled();
  });
});
