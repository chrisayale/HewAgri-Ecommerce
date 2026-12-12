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
  return { Users };
});
jest.mock('../../__models/model.cooperatives', () => {
  class Cooperatives { }
  (Cooperatives as any).findOne = jest.fn();
  return { Cooperatives };
});
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: { destroy: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { destroy: jest.fn() } }));
jest.mock('../../__models/model.extras', () => ({ Extras: { destroy: jest.fn() } }));
jest.mock('../../__helpers/helper.passwords', () => ({ comparePWD: jest.fn(), hashPWD: jest.fn() }));
jest.mock('../../__middlewares/middleware.cookies', () => ({ Middleware: { onSignin: jest.fn(), onVerify: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue(undefined), addRoleToUser: jest.fn() } }));

import { __controllerUsers } from '../controller.users';
import { Users } from '../../__models/model.users';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Hasroles } from '../../__models/model.hasroles';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Extras } from '../../__models/model.extras';
import { comparePWD } from '../../__helpers/helper.passwords';
import { Middleware } from '../../__middlewares/middleware.cookies';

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
