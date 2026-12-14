import { Request, Response } from 'express';

/**
 * Vérifie que la toute PREMIÈRE inscription d'un agriculteur (POST
 * /user/register avec id_cooperative) fixe sa coopérative principale
 * (Users.cooperative_principale_id) et marque son unique adhésion comme
 * principale (Hasmembers.est_principale=true) - voir
 * helper.multiappartenance.ts et controller.members.ts attacher() pour le
 * cas symétrique du rattachement SECONDAIRE.
 */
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
  return { Cooperatives };
});
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: { destroy: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { destroy: jest.fn() } }));
jest.mock('../../__models/model.extras', () => ({ Extras: { destroy: jest.fn() } }));
jest.mock('../../__models/model.parcelles', () => ({ Parcelles: { bulkCreate: jest.fn() } }));
jest.mock('../../__helpers/helper.passwords', () => ({ comparePWD: jest.fn(), hashPWD: jest.fn().mockResolvedValue('hashed') }));
jest.mock('../../__middlewares/middleware.cookies', () => ({ Middleware: { onSignin: jest.fn(), onVerify: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({
  Services: {
    onSendSMS: jest.fn().mockResolvedValue(undefined),
    addRoleToUser: jest.fn().mockImplementation(({ cb }: any) => cb(undefined, { code: 200 })),
    onGenerateCardMember: jest.fn().mockResolvedValue({ code: 200, data: { card: 'CARD', expiresInString: '2027-01-01', expiresInUnix: 123 } }),
    addMemberToCoopec: jest.fn().mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: {} })),
  },
}));

import { __controllerUsers } from '../controller.users';
import { Users } from '../../__models/model.users';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe("controller.users.register - multi-appartenance (première inscription = coopérative principale)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const userInstance: any = new (Users as any)();
    userInstance.toJSON = () => ({ id: 42, phone: '+243810000004' });
    ((Users as any).create as jest.Mock).mockResolvedValue(userInstance);
    const coopInstance: any = new (Cooperatives as any)();
    coopInstance.cooperative = 'Coop A';
    coopInstance.id = 7;
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(coopInstance);
    (Services.addRoleToUser as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200 }));
    (Services.addMemberToCoopec as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: {} }));
  });

  it("fixe cooperative_principale_id sur le profil créé et marque l'adhésion comme PRINCIPALE", async () => {
    const req = {
      body: { nom: 'X', postnom: 'Y', phone: '+243810000004', id_cooperative: 7, idroles: [4] },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    expect((Users.create as jest.Mock).mock.calls[0][0].cooperative_principale_id).toBe(7);
    expect((Services.addMemberToCoopec as jest.Mock).mock.calls[0][0].inputs.est_principale).toBe(true);
  });
});
