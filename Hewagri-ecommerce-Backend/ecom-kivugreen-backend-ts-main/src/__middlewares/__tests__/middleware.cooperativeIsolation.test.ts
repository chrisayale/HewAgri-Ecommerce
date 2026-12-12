import { Request, Response } from 'express';

// The real model files connect their Sequelize definitions to a live
// `config`-driven DB connection at import time (see __databases/connecte.ts).
// Mocking every model that middleware.cooperativeIsolation.ts imports keeps
// these tests DB-free - only the mocked `findOne` is ever used.
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findOne: jest.fn() } }));
jest.mock('../../__models/model.credits', () => ({ Credits: { findOne: jest.fn() } }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: { findOne: jest.fn() } }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: { findOne: jest.fn() } }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: {} }));

import { cooperativeIsolation } from '../middleware.cooperativeIsolation';
import { Credits } from '../../__models/model.credits';
import { Hasmembers } from '../../__models/model.hasmembers';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe('cooperativeIsolation.resource (e.g. PUT/DELETE /credits/credit/:idcredit)', () => {
  const middleware = cooperativeIsolation.resource('Credits');

  it('lets a super_admin (role 1) through regardless of ownership', async () => {
    const req = { params: { idcredit: '42' }, body: {}, query: {}, currentuser: { roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(Credits.findOne).not.toHaveBeenCalled();
  });

  it('403s a user with no cooperative on their account', async () => {
    const req = { params: { idcredit: '42' }, body: {}, query: {}, currentuser: { roles: [3] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('403s when the credit belongs to a different cooperative', async () => {
    (Credits.findOne as jest.Mock).mockResolvedValue({ id: 42, id_cooperative: 9 });
    const req = { params: { idcredit: '42' }, body: {}, query: {}, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('calls next() when the credit belongs to the user\'s own cooperative', async () => {
    (Credits.findOne as jest.Mock).mockResolvedValue({ id: 42, id_cooperative: 5 });
    const req = { params: { idcredit: '42' }, body: {}, query: {}, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.ownCooperativeParam (e.g. GET /credits/bycooperative/:id_cooperative)', () => {
  const middleware = cooperativeIsolation.ownCooperativeParam();

  it('lets a super_admin through for any cooperative id', () => {
    const req = { params: { id_cooperative: '9' }, currentuser: { roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  it('403s a coop user querying another cooperative\'s id', () => {
    const req = { params: { id_cooperative: '9' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('calls next() when the param matches the user\'s own cooperative', () => {
    const req = { params: { id_cooperative: '5' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.validateCreditType', () => {
  it('403s a non-admin/manager trying to create a "cooperative" credit', () => {
    const req = { body: { type_credit: 'cooperative' }, currentuser: { roles: [4] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.validateCreditType(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('allows an admin (role 2) to create a "cooperative" credit', () => {
    const req = { body: { type_credit: 'cooperative' }, currentuser: { roles: [2] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.validateCreditType(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  // Regression test: the model's ENUM value is 'member' (see model.credits.ts),
  // but this check used to compare against 'membre' (FR) and so never ran -
  // any 'member' credit request was silently let through next() even without
  // a cooperative on the account.
  it('403s a "member" credit request from a user with no cooperative', () => {
    const req = { body: { type_credit: 'member' }, currentuser: { roles: [] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.validateCreditType(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('allows a "member" credit request from a user with a cooperative', () => {
    const req = { body: { type_credit: 'member' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.validateCreditType(req, res, next);

    expect(next).toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.superAdminOnly (e.g. GET /members/list/byothercooperatives/:idcooperative)', () => {
  it('403s a non-super-admin', () => {
    const req = { currentuser: { roles: [2] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.superAdminOnly(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('lets a super_admin (role 1) through', () => {
    const req = { currentuser: { roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.superAdminOnly(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.platformAdminOnly (e.g. GET /statistiques/stat/dashboard)', () => {
  it('403s a manager (role 3) - platform-wide stats are not a coop manager\'s business', () => {
    const req = { currentuser: { roles: [3] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.platformAdminOnly(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('403s an agent (role 4) and a client (role 5)', () => {
    for (const roles of [[4], [5]]) {
      const req = { currentuser: { roles } } as unknown as Request;
      const res = mockRes();
      const next = jest.fn();

      cooperativeIsolation.platformAdminOnly(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    }
  });

  it('lets an admin (role 2) through', () => {
    const req = { currentuser: { roles: [2] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.platformAdminOnly(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('lets a super_admin (role 1) through', () => {
    const req = { currentuser: { roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.platformAdminOnly(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.memberByUserId (e.g. GET /stocks/byuser/historiques/:id_membre)', () => {
  const middleware = cooperativeIsolation.memberByUserId();

  it('lets a super_admin through regardless of ownership', async () => {
    const req = { params: { id_membre: '77' }, currentuser: { roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(Hasmembers.findOne).not.toHaveBeenCalled();
  });

  it('403s a user with no cooperative on their account', async () => {
    const req = { params: { id_membre: '77' }, currentuser: { roles: [3] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('403s when the target user belongs to a different cooperative', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ id: 1, TblEcomUserId: 77, TblEcomCooperativeId: 9 });
    const req = { params: { id_membre: '77' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('calls next() when the target user belongs to the same cooperative', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ id: 1, TblEcomUserId: 77, TblEcomCooperativeId: 5 });
    const req = { params: { id_membre: '77' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.requireManagementRole (e.g. GET /credits/dossier/cooperative/:id_cooperative)', () => {
  it('403s an agent (role 4)', () => {
    const req = { currentuser: { roles: [4] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.requireManagementRole(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('403s a client (role 5)', () => {
    const req = { currentuser: { roles: [5] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.requireManagementRole(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('lets a manager (role 3) through', () => {
    const req = { currentuser: { roles: [3] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    cooperativeIsolation.requireManagementRole(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('cooperativeIsolation.financialMemberAccess (e.g. GET /credits/dossier/membre/:id_membre)', () => {
  const middleware = cooperativeIsolation.financialMemberAccess();

  beforeEach(() => {
    (Hasmembers.findOne as jest.Mock).mockReset();
  });

  it('lets a member (any role) consult their OWN dossier', async () => {
    const req = { params: { id_membre: '7' }, currentuser: { __id: 7, roles: [5] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(Hasmembers.findOne).not.toHaveBeenCalled();
  });

  it('403s an agent (role 4) of the SAME cooperative trying to consult ANOTHER member\'s dossier', async () => {
    const req = { params: { id_membre: '7' }, currentuser: { __id: 2, roles: [4], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(Hasmembers.findOne).not.toHaveBeenCalled();
  });

  it('403s a client (role 5) trying to consult ANOTHER member\'s dossier', async () => {
    const req = { params: { id_membre: '7' }, currentuser: { __id: 2, roles: [5], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('403s a manager (role 3) consulting a member from ANOTHER cooperative', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ id: 1, TblEcomUserId: 7, TblEcomCooperativeId: 9 });
    const req = { params: { id_membre: '7' }, currentuser: { __id: 2, roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('lets a manager (role 3) consult a member of their OWN cooperative', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue({ id: 1, TblEcomUserId: 7, TblEcomCooperativeId: 5 });
    const req = { params: { id_membre: '7' }, currentuser: { __id: 2, roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('lets super_admin (role 1) through regardless of ownership', async () => {
    const req = { params: { id_membre: '7' }, currentuser: { __id: 2, roles: [1] } } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(Hasmembers.findOne).not.toHaveBeenCalled();
  });
});
