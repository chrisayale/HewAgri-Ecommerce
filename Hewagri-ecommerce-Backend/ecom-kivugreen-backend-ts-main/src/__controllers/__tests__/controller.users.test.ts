import { Request, Response } from 'express';

// The real model files connect their Sequelize definitions to a live
// `config`-driven DB connection at import time. Mocking connecte's
// `define`/`transaction` keeps every model file (including the ones this
// test doesn't care about, loaded transitively through controller.users.ts)
// import-safe without a real MySQL connection.
jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

jest.mock('../../__models/model.users', () => {
  class Users { }
  (Users as any).findOne = jest.fn();
  (Users as any).create = jest.fn();
  return { Users };
});
jest.mock('../../__models/model.cooperatives', () => {
  class Cooperatives { }
  (Cooperatives as any).findOne = jest.fn();
  (Cooperatives as any).findAll = jest.fn();
  (Cooperatives as any).scope = jest.fn(() => Cooperatives);
  return { Cooperatives };
});
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: { destroy: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { destroy: jest.fn(), findOne: jest.fn() } }));
jest.mock('../../__models/model.extras', () => {
  class Extras { }
  (Extras as any).destroy = jest.fn();
  (Extras as any).create = jest.fn();
  (Extras as any).findOne = jest.fn();
  return { Extras };
});
jest.mock('../../__helpers/helper.passwords', () => ({
  comparePWD: jest.fn(),
  hashPWD: jest.fn(),
  isValidPin4: (pin: unknown) => typeof pin === 'string' && /^\d{4}$/.test(pin),
}));
jest.mock('../../__middlewares/middleware.cookies', () => ({ Middleware: { onSignin: jest.fn(), onVerify: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue(undefined), addRoleToUser: jest.fn() } }));

import { __controllerUsers } from '../controller.users';
import { Users } from '../../__models/model.users';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Roles } from '../../__models/model.roles';
import { Hasroles } from '../../__models/model.hasroles';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Extras } from '../../__models/model.extras';
import { comparePWD, hashPWD, isValidPin4 } from '../../__helpers/helper.passwords';
import { Middleware } from '../../__middlewares/middleware.cookies';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function fakeDbUser(overrides: { roles: number[]; isvalidated?: number; password?: string }) {
  const user: any = new (Users as any)();
  user.id = 42;
  user.phone = '+243810000000';
  user.uuid = 'uuid-42';
  user.toJSON = () => ({
    password: overrides.password ?? 'hashed-pwd',
    isvalidated: overrides.isvalidated ?? 1,
    __tbl_ecom_roles: overrides.roles.map(id => ({ id })),
  });
  return user;
}

describe('controller.users.auth (POST /user/auth - admin + POS login)', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    ((Cooperatives as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    ((Cooperatives as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    (comparePWD as jest.Mock).mockReset();
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'fake.jwt.token'));
  });

  it('signs the token with the user\'s REAL roles, not the endpoint allowlist (regression)', async () => {
    // This user only has role 4 (agent/livreur) in DB.
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeDbUser({ roles: [4] }));
    (comparePWD as jest.Mock).mockResolvedValue(true);

    const req = { body: { phone: '+243810000000', password: 'pwd' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.auth(req, res, jest.fn());
    // let the inner .then() chains resolve
    await new Promise(process.nextTick);

    expect(Middleware.onSignin).toHaveBeenCalled();
    const signedData = (Middleware.onSignin as jest.Mock).mock.calls[0][0].data;
    // Bug was: signedData.roles === [1,3,2,4] (hardcoded allowlist) for EVERY
    // successful login, regardless of this user's real role.
    expect(signedData.roles).toEqual([4]);
  });

  it('rejects a role not allowed on this endpoint (e-commerce client, role 5)', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeDbUser({ roles: [5] }));
    (comparePWD as jest.Mock).mockResolvedValue(true);

    const req = { body: { phone: '+243810000000', password: 'pwd' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.auth(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('rejects an incorrect password', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeDbUser({ roles: [4] }));
    (comparePWD as jest.Mock).mockRejectedValue(new Error('no match'));

    const req = { body: { phone: '+243810000000', password: 'wrong' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.auth(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });
});

describe("connexion du responsable d'une coopérative désactivée", () => {
  const coops = (...statuts: string[]) => ((Cooperatives as any).findAll as jest.Mock).mockReset().mockResolvedValue(statuts.map((statut, i) => ({ toJSON: () => ({ id: 70 + i, statut }) })));
  const connecter = async (voie: 'auth' | 'authbank', roles: number[]) => {
    ((Users as any).findOne as jest.Mock).mockReset().mockResolvedValue(fakeDbUser({ roles }));
    (comparePWD as jest.Mock).mockReset().mockResolvedValue(true);
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((_o: any, cb: Function) => cb(null, 'jeton'));
    const res = mockRes();
    await (__controllerUsers as any)[voie]({ body: { phone: '+243810000000', password: 'pwd' } }, res, jest.fn());
    await new Promise((r) => setTimeout(r, 5));
    return { res, signe: (Middleware.onSignin as jest.Mock).mock.calls[0]?.[0].data };
  };

  it('gérant : refusé, aucun jeton', async () => {
    coops('inactive');
    const { res, signe } = await connecter('auth', [3]);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(signe).toBeUndefined();
  });
  it.each([1, 2])('administrateur (rôle %i) : connecté, sans la coopérative désactivée', async (role) => {
    coops('inactive');
    const { res, signe } = await connecter('auth', [role, 3]);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(signe.id_cooperative).toBeUndefined();
  });
  it('coopérative active, ou une autre encore active : connecté avec la bonne', async () => {
    coops('active');
    expect((await connecter('auth', [3])).signe.id_cooperative).toBe(70);
    coops('inactive', 'active');
    expect((await connecter('auth', [3])).signe.id_cooperative).toBe(71);
  });
  it("la connexion banque ne donne pas accès à la coopérative désactivée", async () => {
    coops('inactive');
    (Roles as any).findAll = jest.fn().mockResolvedValue([]);
    const { signe } = await connecter('authbank', [3]);
    expect(signe).toBeDefined();
    expect(signe.id_cooperative).toBeUndefined();
  });
  it('compte sans coopérative (livreur) : inchangé', async () => {
    coops();
    expect((await connecter('auth', [4])).res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.users.register (POST /user/register | /user/add)', () => {
  it('403s a caller trying to self-escalate to super_admin (regression)', async () => {
    const req = {
      body: { idroles: [1], nom: 'X', postnom: 'Y', phone: '+243810000001' },
      currentuser: { __id: 1, roles: [4] }, // agent, not allowed to grant role 1
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('403s a plain agent trying to create any staff account', async () => {
    const req = {
      body: { idroles: [4], nom: 'X', postnom: 'Y', phone: '+243810000002' },
      currentuser: { __id: 1, roles: [4] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('lets a manager (role 3) create an agent (role 4) account', async () => {
    const req = {
      body: { idroles: [4], nom: 'X', postnom: 'Y', phone: '+243810000003' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());

    // Should pass the guard and proceed into the real (mocked) flow,
    // i.e. not blocked with 403.
    expect(res.status).not.toHaveBeenCalledWith(403);
  });
});

describe('controller.users.update / delete (PUT|DELETE /user/:iduser - IDOR regression)', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    (Hasroles.destroy as jest.Mock).mockReset().mockResolvedValue(1);
    (Hasmembers.destroy as jest.Mock).mockReset().mockResolvedValue(1);
    (Extras.destroy as jest.Mock).mockReset().mockResolvedValue(1);
  });

  it('403s a user trying to update ANOTHER user\'s account', async () => {
    const req = {
      params: { iduser: '99' },
      body: { nom: 'Hacked' },
      currentuser: { __id: 1, roles: [4] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.update(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('lets a user update their OWN account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.update = jest.fn().mockResolvedValue(fakeUser);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '1' },
      body: { nom: 'MyNewName' },
      currentuser: { __id: 1, roles: [4] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.update(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).not.toHaveBeenCalledWith(403);
  });

  it('403s a user trying to delete ANOTHER user\'s account', async () => {
    const req = {
      params: { iduser: '99' },
      currentuser: { __id: 1, roles: [4] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.delete(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('lets an admin (role 2) delete another user\'s account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.toJSON = () => ({ id: 99 });
    fakeUser.destroy = jest.fn().mockResolvedValue(1);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '99' },
      currentuser: { __id: 1, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.delete(req, res, jest.fn());
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(res.status).not.toHaveBeenCalledWith(403);
  });

  // --- Role hierarchy (manager demoted to activation-only; no acting "up") ---

  it('403s a manager (role 3) trying to update another user (activation-only now)', async () => {
    const req = {
      params: { iduser: '99' },
      body: { nom: 'Hacked' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.update(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('403s a manager (role 3) trying to delete another user (activation-only now)', async () => {
    const req = {
      params: { iduser: '99' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.delete(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('403s an admin (role 2) trying to update a super_admin (role 1) account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.toJSON = () => ({ __tbl_ecom_roles: [{ id: 1 }] });
    fakeUser.update = jest.fn();
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '1' },
      body: { nom: 'Hacked' },
      currentuser: { __id: 2, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.update(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(fakeUser.update).not.toHaveBeenCalled();
  });

  it('403s an admin (role 2) trying to delete a super_admin (role 1) account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.toJSON = () => ({ id: 1, __tbl_ecom_roles: [{ id: 1 }] });
    fakeUser.destroy = jest.fn();
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '1' },
      currentuser: { __id: 2, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.delete(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(fakeUser.destroy).not.toHaveBeenCalled();
    expect(Hasroles.destroy).not.toHaveBeenCalled();
  });

  it('lets an admin (role 2) delete a manager (role 3, equal-or-lower privilege) account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.toJSON = () => ({ id: 50, __tbl_ecom_roles: [{ id: 3 }] });
    fakeUser.destroy = jest.fn().mockResolvedValue(1);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '50' },
      currentuser: { __id: 2, roles: [2] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.delete(req, res, jest.fn());
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(res.status).not.toHaveBeenCalledWith(403);
  });
});

describe('controller.users.validate (PUT /user/validate/:iduser - account approval)', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
  });

  it('403s a non-admin trying to approve a pending account', async () => {
    const req = {
      params: { iduser: '10' },
      currentuser: { __id: 1, roles: [4] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.validate(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('lets a manager (role 3) approve a pending account', async () => {
    const fakeUser: any = new (Users as any)();
    fakeUser.toJSON = () => ({ phone: '+243810000000', nom: 'Test', isvalidated: 0 });
    fakeUser.update = jest.fn().mockResolvedValue(fakeUser);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeUser);

    const req = {
      params: { iduser: '10' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.validate(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).not.toHaveBeenCalledWith(403);
  });
});

describe('controller.users.signin (POST /user/signin - public e-commerce login)', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    (comparePWD as jest.Mock).mockReset();
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'fake.jwt.token'));
  });

  // Documents the intentional behavior: unlike /user/auth, this public
  // endpoint accepts ANY known role - a staff account can shop too. See the
  // comment above signin() for why the old allowedRoles check was removed.
  it('lets an e-commerce client (role 5) sign in', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeDbUser({ roles: [5] }));
    (comparePWD as jest.Mock).mockResolvedValue(true);

    const req = { body: { phone: '+243810000000', password: 'pwd' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signin(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).not.toHaveBeenCalledWith(401);
    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(Middleware.onSignin).toHaveBeenCalled();
  });

  it('lets a staff account (super_admin, role 1) sign in too - no role restriction by design', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(fakeDbUser({ roles: [1] }));
    (comparePWD as jest.Mock).mockResolvedValue(true);

    const req = { body: { phone: '+243810000000', password: 'pwd' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signin(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(Middleware.onSignin).toHaveBeenCalled();
  });
});

describe('controller.users.signup (POST /user/signup - e-commerce client registration)', () => {
  function fakeNewUser() {
    const user: any = new (Users as any)();
    user.id = 7;
    user.toJSON = () => ({
      id: 7, nom: 'Jean', postnom: 'Kalala', phone: '0810000000', email: 'jean@mail.com',
      idprovince: 1, idterritoire: 1, idvillage: 1, isvalidated: 0, password: 'hashed',
    });
    return user;
  }

  function fakeExtras() {
    const extras: any = new (Extras as any)();
    extras.id = 1;
    return extras;
  }

  const validBody = {
    nom: 'Jean', postnom: 'Kalala', phone: '0810000000', password: 'secret123',
  };

  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    ((Users as any).create as jest.Mock).mockReset();
    ((Extras as any).create as jest.Mock).mockReset().mockResolvedValue(fakeExtras());
    (hashPWD as jest.Mock).mockReset().mockResolvedValue('hashed');
    (Services.addRoleToUser as jest.Mock).mockReset().mockImplementation(
      ({ cb }: any) => cb(null, { code: 200 })
    );
    (Services.onSendSMS as jest.Mock).mockReset().mockResolvedValue({ code: 200 });
  });

  it('rejects a duplicate phone with a clear French message, without touching Users.create', async () => {
    const dup: any = new (Users as any)();
    dup.toJSON = () => ({ phone: '0810000000', email: 'other@mail.com' });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(dup);

    const req = { body: validBody } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signup(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0].data).toMatch(/téléphone/i);
    expect((Users as any).create).not.toHaveBeenCalled();
  });

  it('rejects a duplicate email with a clear French message distinct from the phone case', async () => {
    const dup: any = new (Users as any)();
    dup.toJSON = () => ({ phone: '0899999999', email: 'jean@mail.com' });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(dup);

    const req = { body: { ...validBody, email: 'jean@mail.com' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signup(req, res, jest.fn());
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0].data).toMatch(/email/i);
    expect((Users as any).create).not.toHaveBeenCalled();
  });

  it('creates the account, sends the OTP, and responds 201 on success (no token yet - see verify())', async () => {
    ((Users as any).create as jest.Mock).mockResolvedValue(fakeNewUser());

    const req = { body: validBody } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signup(req, res, jest.fn());
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(Services.onSendSMS).toHaveBeenCalled();
  });

  it('on a DB error without a populated .errors array, rolls back exactly once and responds instead of hanging (regression)', async () => {
    const dbError = new Error('ER_LOCK_WAIT_TIMEOUT');
    ((Users as any).create as jest.Mock).mockRejectedValue(dbError);
    const transaction = { commit: jest.fn(), rollback: jest.fn().mockResolvedValue(undefined) };
    (require('../../__databases/connecte').connect.transaction as jest.Mock).mockResolvedValueOnce(transaction);

    const req = { body: validBody } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.signup(req, res, jest.fn());
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
  });
});

describe('controller.users.definirpin / loginparcarte (connexion agriculteur par scan de carte + PIN)', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    (Hasmembers.findOne as jest.Mock).mockReset();
    (comparePWD as jest.Mock).mockReset();
    (hashPWD as jest.Mock).mockReset();
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'fake.jwt.token'));
  });

  it('definirpin rejette un PIN qui ne fait pas 4 chiffres', async () => {
    const req = { body: { pin: '123' }, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.definirpin(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('definirpin hash et enregistre le PIN sur son propre compte', async () => {
    const user = fakeDbUser({ roles: [5] });
    (user as any).update = jest.fn().mockResolvedValue(true);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    (hashPWD as jest.Mock).mockResolvedValue('hashed-pin');

    const req = { body: { pin: '1234' }, currentuser: { __id: 42 } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.definirpin(req, res);
    await new Promise(process.nextTick);

    expect((user as any).update).toHaveBeenCalledWith({ pin_hash: 'hashed-pin' });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('loginparcarte : carte introuvable -> 404, jamais de token émis', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(null);
    const req = { body: { carte: 'xxx', pin: '1234' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.loginparcarte(req, res);
    await new Promise(process.nextTick);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it("loginparcarte : 406 si le compte n'a pas encore défini de PIN", async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ TblEcomUserId: 42 }) });
    const user = fakeDbUser({ roles: [5] });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);

    const req = { body: { carte: 'abc123', pin: '1234' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.loginparcarte(req, res);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('loginparcarte : PIN incorrect -> 403', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ TblEcomUserId: 42 }) });
    const user = fakeDbUser({ roles: [5] });
    (user as any).toJSON = () => ({ pin_hash: 'hashed-pin-reel', isvalidated: 1, __tbl_ecom_roles: [{ id: 5 }] });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    (comparePWD as jest.Mock).mockResolvedValue(false);

    const req = { body: { carte: 'abc123', pin: '0000' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.loginparcarte(req, res);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('loginparcarte : carte + PIN corrects -> émet un token (même format que signin)', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ TblEcomUserId: 42 }) });
    const user = fakeDbUser({ roles: [5] });
    (user as any).toJSON = () => ({ pin_hash: 'hashed-pin', isvalidated: 1, __tbl_ecom_roles: [{ id: 5 }] });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    (comparePWD as jest.Mock).mockResolvedValue(true);

    const req = { body: { carte: 'abc123', pin: '1234' } } as unknown as Request;
    const res = mockRes();
    await __controllerUsers.loginparcarte(req, res);
    await new Promise(process.nextTick);

    expect(Middleware.onSignin).toHaveBeenCalled();
    const signedData = (Middleware.onSignin as jest.Mock).mock.calls[0][0].data;
    expect(signedData.roles).toEqual([5]);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.users.authcooperative (POST /user/auth/cooperative - connexion POS coopérative par PIN)', () => {
  const coop = (o: any = {}) => ({ toJSON: () => ({ id: 7, cooperative: 'Coop Test', phone: '0810000999', email: 'c@t.cd', statut: 'active', id_responsable: null, pin_hash: 'HASH:4826', ...o }) });
  const call = async (body: any) => {
    const res = mockRes();
    await __controllerUsers.authcooperative({ body } as unknown as Request, res);
    return { status: (res.status as jest.Mock).mock.calls[0]?.[0], body: (res.json as jest.Mock).mock.calls[0]?.[0] };
  };
  beforeEach(() => {
    ((Cooperatives as any).findAll as jest.Mock).mockReset().mockResolvedValue([coop()]);
    ((Users as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    (comparePWD as jest.Mock).mockReset().mockImplementation(async ({ plaintext, hashedtext }: any) => hashedtext === `HASH:${plaintext}`);
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'fake.jwt.token'));
  });

  it('refuse un PIN qui ne fait pas exactement 4 chiffres, sans interroger la base', async () => {
    for (const pin of ['12', '12345', 'abcd', '']) {
      const r = await call({ identifiant: 'RG-1', pin });
      expect(r.status).toBe(406);
    }
    expect((Cooperatives as any).findAll).not.toHaveBeenCalled();
  });

  it('bon PIN : jeton scopé sur la coopérative, rôle manager uniquement, sans pin_hash dans la réponse', async () => {
    const r = await call({ identifiant: 'RG-1', pin: '4826' });
    expect(r.status).toBe(200);
    // Session du terminal POS : une journée de travail, pas 45 min (sinon
    // le caissier est renvoyé à la connexion en pleine opération).
    expect((Middleware.onSignin as jest.Mock).mock.calls[0][0].expiresIn).toBe(process.env.APP_EXPIRES_IN_POS || '12h');
    const signed = (Middleware.onSignin as jest.Mock).mock.calls[0][0].data;
    expect(signed).toMatchObject({ roles: [3], id_cooperative: 7 });
    expect(JSON.stringify(r.body)).not.toMatch(/pin_hash|HASH:/);
    expect(JSON.stringify(signed)).not.toMatch(/4826|HASH:/);
  });

  it('mauvais PIN et identifiant inconnu : même réponse générique 403', async () => {
    const mauvais = await call({ identifiant: 'RG-1', pin: '1111' });
    ((Cooperatives as any).findAll as jest.Mock).mockResolvedValue([]);
    const inconnu = await call({ identifiant: 'INCONNU', pin: '1111' });
    expect(mauvais.status).toBe(403);
    expect(inconnu.status).toBe(403);
    expect(inconnu.body).toEqual(mauvais.body);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
    // comparaison factice exécutée même sans candidat (temps de réponse comparable)
    expect(comparePWD).toHaveBeenCalledTimes(2);
  });

  it('coopérative non active : aucun jeton', async () => {
    ((Cooperatives as any).findAll as jest.Mock).mockResolvedValue([coop({ statut: 'en_attente' })]);
    const r = await call({ identifiant: 'RG-1', pin: '4826' });
    expect(r.status).toBe(406);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------
// Enrôlement d'un membre depuis le POS (multipart : photos KYC jointes)
// ---------------------------------------------------------------------
import { connect } from '../../__databases/connecte';
import { Parcelles } from '../../__models/model.parcelles';

const attendreReponse = async (res: any) => {
  for (let i = 0; i < 50 && res.status.mock.calls.length === 0; i++) await new Promise(r => setTimeout(r, 0));
};

describe('controller.users.register - enrôlement membre POS', () => {
  let tx: any;
  beforeEach(() => {
    jest.clearAllMocks();
    tx = { commit: jest.fn(), rollback: jest.fn() };
    (connect.transaction as jest.Mock).mockResolvedValue(tx);
    (Users as any).findOne.mockResolvedValue(null);
    (Users as any).create.mockImplementation(async () => Object.assign(new (Users as any)(), { toJSON: () => ({ id: 77, phone: '+243810000301' }) }));
    (Cooperatives as any).findOne.mockResolvedValue(Object.assign(new (Cooperatives as any)(), { id: 1, cooperative: 'Coop Test' }));
    (Services as any).addRoleToUser = jest.fn(({ cb }: any) => cb(undefined, { code: 200 }));
    (Services as any).onGenerateCardMember = jest.fn().mockResolvedValue({ code: 200, data: { card: 'CARD', expiresInString: '2027', expiresInUnix: 1 } });
    (Services as any).addMemberToCoopec = jest.fn(({ cb }: any) => cb(undefined, { code: 200 }));
    (Services as any).onSendSMS = jest.fn().mockResolvedValue(undefined);
    (Services as any).uploadfile = jest.fn(async ({ inputs: { type } }: any) => ({ code: 200, data: { fullpath: `/uploads/${type}.jpg` } }));
    (Parcelles as any).bulkCreate = jest.fn().mockResolvedValue([]);
  });

  const corpsMultipart = () => ({
    nom: 'kasi', postnom: 'mwamba', genre: 'F', date_naiss: '01/02/1990', phone: '0810000301',
    id_cooperative: '1', idroles: '[4,5]', a_telephone: 'true', consent_kyc: 'true', consent_accepted: 'true',
    idpays: '1', idprovince: '2', idterritoire: '3', idchefferie: '4', idgroupement: '5', idvillage: '6',
    adresse_lieu_dit: 'Derrière l\'école', collecteur_agent_id: '9',
    parcelles: JSON.stringify([{ superficie_ha: '1.5', culture: 'Café' }]),
  });

  it('enregistre localisation complète et photos KYC (dossier Extras), jamais les URI dans Users', async () => {
    const req = {
      body: corpsMultipart(),
      files: { photo_kyc: { mimetype: 'image/jpeg' }, photo_carte_identite: { mimetype: 'image/png' } },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());
    await attendreReponse(res);

    expect(res.status).toHaveBeenCalledWith(200);
    const cree = (Users as any).create.mock.calls[0][0];
    expect(cree).toMatchObject({ idpays: 1, idprovince: 2, idterritoire: 3, idchefferie: 4, idgroupement: 5, idvillage: 6, adresse_lieu_dit: 'Derrière l\'école', consent_kyc: true, collecteur_agent_id: 9 });
    expect(cree).not.toHaveProperty('photo_kyc');
    expect((Services as any).uploadfile).toHaveBeenCalledTimes(2);
    expect((Extras as any).create).toHaveBeenCalledWith(
      { id_user: 77, photo_kyc: '/uploads/photo_kyc.jpg', photo_carte_identite: '/uploads/photo_carte_identite.jpg' },
      { transaction: tx },
    );
    expect((Parcelles as any).bulkCreate.mock.calls[0][0][0]).toMatchObject({ superficie_ha: 1.5, culture: 'Café', id_user: 77 });
    expect(tx.commit).toHaveBeenCalled();
  });

  it("annule tout (aucun membre sans ses parcelles) si l'enregistrement des parcelles échoue", async () => {
    (Parcelles as any).bulkCreate.mockRejectedValue(new Error('boom'));
    const req = { body: corpsMultipart(), files: {}, currentuser: { __id: 1, roles: [3] } } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());
    await attendreReponse(res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(tx.rollback).toHaveBeenCalled();
    expect(tx.commit).not.toHaveBeenCalled();
    expect((Services as any).addRoleToUser).not.toHaveBeenCalled();
  });

  it("refuse une photo KYC qui n'est pas une image, avant toute écriture", async () => {
    const req = { body: corpsMultipart(), files: { photo_kyc: { mimetype: 'application/pdf' } }, currentuser: { __id: 1, roles: [3] } } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Users as any).create).not.toHaveBeenCalled();
    expect((Services as any).uploadfile).not.toHaveBeenCalled();
  });
});

describe('controller.users.signinpin (POST /user/signinpin - connexion numéro + code PIN)', () => {
  let prochainId = 1000;
  /** Un id différent par compte : le verrou anti-devinette est partagé par toute l'API. */
  function compte(champs: Record<string, any>) {
    const user: any = new (Users as any)();
    user.id = ++prochainId;
    user.phone = '+243810000000';
    user.uuid = 'uuid-pin';
    user.toJSON = () => ({ id: user.id, nom: 'Jean', password: 'hash-mdp', isvalidated: 1, __tbl_ecom_roles: [{ id: 5 }], ...champs });
    return user;
  }
  const corps = (res: Response) => (res.json as jest.Mock).mock.calls[0][0].data;

  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    (comparePWD as jest.Mock).mockReset();
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'jeton.pin'));
  });

  it('400 si le PIN ne fait pas exactement 4 chiffres, sans chercher le compte', async () => {
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '12a4' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('numéro inconnu : 403 avec le même message qu\'un mauvais PIN (ne révèle pas le compte)', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(null);
    (comparePWD as jest.Mock).mockResolvedValue(false);
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0819999999', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(corps(res).message).toBe('Numéro ou code PIN incorrect.');
    expect(comparePWD).toHaveBeenCalled();
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('428 PIN_ABSENT si le compte n\'a pas encore de code PIN', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(compte({ pin_hash: null }));
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(428);
    expect(corps(res).code).toBe('PIN_ABSENT');
  });

  it('PIN incorrect : décompte les essais puis bloque le compte, même avec le bon PIN ensuite', async () => {
    const user = compte({ pin_hash: 'hash-pin' });
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    (comparePWD as jest.Mock).mockResolvedValue(false);
    const statuts: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = mockRes();
      await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '1111' } } as unknown as Request, res);
      statuts.push((res.status as jest.Mock).mock.calls[0][0]);
      if (i === 0) expect(corps(res).essais_restants).toBe(4);
    }
    expect(statuts).toEqual([403, 403, 403, 403, 429]);

    (comparePWD as jest.Mock).mockResolvedValue(true);
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(corps(res).code).toBe('PIN_BLOQUE');
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('406 COMPTE_NON_VALIDE si le compte n\'est pas vérifié (le site redirige vers la validation)', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(compte({ pin_hash: 'hash-pin', isvalidated: 0 }));
    (comparePWD as jest.Mock).mockResolvedValue(true);
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('bon PIN : jeton émis, et le compte renvoyé ne contient ni mot de passe ni PIN', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(compte({ pin_hash: 'hash-pin', __tbl_ecom_roles: [{ id: 8 }] }));
    (comparePWD as jest.Mock).mockResolvedValue(true);
    const res = mockRes();
    await __controllerUsers.signinpin({ body: { phone: '0810000000', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(corps(res).token).toBe('jeton.pin');
    expect(corps(res).user).not.toHaveProperty('password');
    expect(corps(res).user).not.toHaveProperty('pin_hash');
    expect((Middleware.onSignin as jest.Mock).mock.calls[0][0].data.roles).toEqual([8]);
  });
});

describe('controller.users.demandercodepin / definirpinparcode (création du PIN par code SMS)', () => {
  let prochainId = 2000;
  function compte(champs: Record<string, any> = {}) {
    const user: any = new (Users as any)();
    user.id = ++prochainId;
    user.phone = '+243825391607';
    user.uuid = 'uuid-sms';
    user.update = jest.fn().mockResolvedValue(true);
    user.toJSON = () => ({ id: user.id, phone: '+243825391607', isvalidated: 0, __tbl_ecom_roles: [{ id: 5 }], ...champs });
    return user;
  }
  function extras(code: string) {
    const e: any = new (Extras as any)();
    e.update = jest.fn().mockResolvedValue(true);
    e.toJSON = () => ({ verification: code });
    return e;
  }
  const corps = (res: Response) => (res.json as jest.Mock).mock.calls[0][0].data;

  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    ((Extras as any).findOne as jest.Mock).mockReset();
    ((Extras as any).create as jest.Mock).mockReset();
    (hashPWD as jest.Mock).mockReset().mockResolvedValue('hash-nouveau-pin');
    (Services.onSendSMS as jest.Mock).mockReset().mockResolvedValue({ code: 200 });
    (Middleware.onSignin as jest.Mock).mockReset().mockImplementation((opts: any, cb: Function) => cb(null, 'jeton.sms'));
  });

  it('demandercodepin : numéro inconnu -> 404, aucun SMS', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();
    await __controllerUsers.demandercodepin({ body: { phone: '0819999999' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(Services.onSendSMS).not.toHaveBeenCalled();
  });

  it('demandercodepin : enregistre un code à 6 chiffres et l\'envoie par SMS au numéro du compte', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(compte());
    const e = extras('000000');
    ((Extras as any).findOne as jest.Mock).mockResolvedValue(e);
    const res = mockRes();
    await __controllerUsers.demandercodepin({ body: { phone: '0825391607' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(200);
    const code = e.update.mock.calls[0][0].verification;
    expect(code).toMatch(/^\d{6}$/);
    const sms = (Services.onSendSMS as jest.Mock).mock.calls[0][0];
    expect(sms.to).toBe('+243825391607');
    expect(sms.content).toContain(code);
    expect(corps(res).telephone_masque).toBe('+243 ••• ••• 607');
  });

  it('definirpinparcode : refuse un PIN trop simple', async () => {
    const res = mockRes();
    await __controllerUsers.definirpinparcode({ body: { phone: '0825391607', code: '482913', pin: '1234' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect((Users as any).findOne).not.toHaveBeenCalled();
  });

  it('definirpinparcode : mauvais code SMS -> 403, PIN inchangé', async () => {
    const user = compte();
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    ((Extras as any).findOne as jest.Mock).mockResolvedValue(extras('482913'));
    const res = mockRes();
    await __controllerUsers.definirpinparcode({ body: { phone: '0825391607', code: '111222', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(corps(res).code).toBe('CODE_INCORRECT');
    expect(user.update).not.toHaveBeenCalled();
  });

  it('definirpinparcode : bon code -> PIN enregistré, compte validé, code SMS invalidé, connexion directe', async () => {
    const user = compte();
    const e = extras('482913');
    ((Users as any).findOne as jest.Mock).mockResolvedValue(user);
    ((Extras as any).findOne as jest.Mock).mockResolvedValue(e);
    const res = mockRes();
    await __controllerUsers.definirpinparcode({ body: { phone: '0825391607', code: '482913', pin: '2580' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(user.update).toHaveBeenCalledWith({ pin_hash: 'hash-nouveau-pin', isvalidated: 1 });
    expect(e.update.mock.calls[0][0].verification).not.toBe('482913');
    expect(corps(res).token).toBe('jeton.sms');
    expect(corps(res).user).not.toHaveProperty('pin_hash');
  });
});

describe('controller.users.signup avec code PIN (le site n\'envoie plus de mot de passe)', () => {
  const corpsPin = { nom: 'Jean', postnom: 'Kalala', phone: '0810000000', pin: '2580' };

  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    ((Users as any).create as jest.Mock).mockReset();
    (hashPWD as jest.Mock).mockReset().mockResolvedValue('hash-pin');
  });

  it('refuse un PIN trop simple ou qui ne fait pas 4 chiffres', async () => {
    for (const pin of ['1234', '0000', '12345', 'abcd']) {
      const res = mockRes();
      await __controllerUsers.signup({ body: { ...corpsPin, pin } } as unknown as Request, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(406);
    }
    expect((Users as any).create).not.toHaveBeenCalled();
  });

  it('enregistre le PIN (pin_hash) à la création du compte', async () => {
    ((Users as any).create as jest.Mock).mockReturnValue(new Promise(() => { }));
    const res = mockRes();
    await __controllerUsers.signup({ body: corpsPin } as unknown as Request, res, jest.fn());
    await new Promise(process.nextTick);
    expect(hashPWD).toHaveBeenCalledWith({ plaintext: '2580' });
    expect((Users as any).create).toHaveBeenCalledWith(expect.objectContaining({ pin_hash: 'hash-pin', password: 'hash-pin' }), expect.anything());
  });
});
