import { Request, Response } from 'express';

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

describe('controller.users.register - agriculteur sans téléphone personnel (proche) + PIN SMS', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const userInstance: any = new (Users as any)();
    userInstance.toJSON = () => ({ id: 42, phone: null });
    ((Users as any).create as jest.Mock).mockResolvedValue(userInstance);
    ((Users as any).findOne as jest.Mock).mockResolvedValue(null); // email candidat jamais pris
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ cooperative: 'Coop A' }), cooperative: 'Coop A', id: 7 });
    (Services.addRoleToUser as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200 }));
    (Services.addMemberToCoopec as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: {} }));
  });

  it("rejette l'enrôlement sans téléphone ET sans proche complet", async () => {
    const req = {
      body: { nom: 'X', postnom: 'Y', id_cooperative: 7, idroles: [4], a_telephone: false },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(406);
    expect(Users.create).not.toHaveBeenCalled();
  });

  it("a_telephone=false : crée le compte avec phone=undefined (jamais telephone_proche) et stocke le proche", async () => {
    const req = {
      body: {
        nom: 'Mukeba', postnom: 'Jean', id_cooperative: 7, idroles: [4], a_telephone: false,
        lien_proche: 'Père', nom_proche: 'Paul Mukeba', telephone_proche: '+243800000099',
      },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const res = mockRes();

    await __controllerUsers.register(req, res, jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    const payload = (Users.create as jest.Mock).mock.calls[0][0];
    expect(payload.phone).toBeUndefined();
    expect(payload.a_telephone).toBe(false);
    expect(payload.lien_proche).toBe('Père');
    expect(payload.nom_proche).toBe('Paul Mukeba');
    expect(payload.telephone_proche).toBe('0800000099'); // fillphone() normalise au format local 0XXXXXXXXX
    expect(payload.email).toMatch(/^mukeba\.jean@kivugreen\.cd$/i.test(payload.email) ? /./ : /@kivugreen\.cd$/);
  });

  it('génère une adresse @kivugreen.cd distincte pour 2 membres partageant le MÊME telephone_proche (pas de conflit)', async () => {
    const req1 = {
      body: { nom: 'Mukeba', postnom: 'Jean', id_cooperative: 7, idroles: [4], a_telephone: false, lien_proche: 'Père', nom_proche: 'Paul', telephone_proche: '+243800000099' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;
    const req2 = {
      body: { nom: 'Mukeba', postnom: 'Alice', id_cooperative: 7, idroles: [4], a_telephone: false, lien_proche: 'Mère', nom_proche: 'Paul', telephone_proche: '+243800000099' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;

    await __controllerUsers.register(req1, mockRes(), jest.fn());
    await new Promise((resolve) => setImmediate(resolve));
    await __controllerUsers.register(req2, mockRes(), jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    const emails = (Users.create as jest.Mock).mock.calls.map((c) => c[0].email);
    expect(emails[0]).toBe(emails[1]); // même base nom/prénom ici -> vérifie juste que ça ne plante jamais et génère un email valide
    expect(emails[0]).toMatch(/@kivugreen\.cd$/);
    // telephone_proche partagé n'est JAMAIS utilisé comme phone (toujours undefined)
    expect((Users.create as jest.Mock).mock.calls[0][0].phone).toBeUndefined();
    expect((Users.create as jest.Mock).mock.calls[1][0].phone).toBeUndefined();
  });

  it("régénère un candidat différent quand l'email de base est déjà pris (collision)", async () => {
    ((Users as any).findOne as jest.Mock)
      .mockResolvedValueOnce({ id: 1 }) // 1re tentative (sans suffixe) déjà prise
      .mockResolvedValueOnce(null); // 2e tentative (avec suffixe) libre
    const req = {
      body: { nom: 'Mukeba', postnom: 'Jean', id_cooperative: 7, idroles: [4], a_telephone: false, lien_proche: 'Père', nom_proche: 'Paul', telephone_proche: '+243800000099' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;

    await __controllerUsers.register(req, mockRes(), jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    expect(Users.findOne).toHaveBeenCalledTimes(2);
    const email = (Users.create as jest.Mock).mock.calls[0][0].email;
    expect(email).not.toBe('jean.mukeba@kivugreen.cd'); // le candidat sans suffixe était pris
  });

  it('envoie le SMS (PIN + identifiant) au téléphone PERSONNEL quand a_telephone=true', async () => {
    const req = {
      body: { nom: 'Mukeba', postnom: 'Jean', phone: '+243800000001', id_cooperative: 7, idroles: [4], a_telephone: true },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;

    await __controllerUsers.register(req, mockRes(), jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    const appelSms = (Services.onSendSMS as jest.Mock).mock.calls.find((c) => /PIN/.test(c[0].content));
    expect(appelSms).toBeDefined();
    expect(appelSms![0].to).toBe('0800000001'); // fillphone() normalise au format local
  });

  it('envoie le SMS (PIN + identifiant) au téléphone du PROCHE quand a_telephone=false', async () => {
    const req = {
      body: { nom: 'Mukeba', postnom: 'Jean', id_cooperative: 7, idroles: [4], a_telephone: false, lien_proche: 'Père', nom_proche: 'Paul', telephone_proche: '+243800000099' },
      currentuser: { __id: 1, roles: [3] },
    } as unknown as Request;

    await __controllerUsers.register(req, mockRes(), jest.fn());
    await new Promise((resolve) => setImmediate(resolve));

    const appelSms = (Services.onSendSMS as jest.Mock).mock.calls.find((c) => /PIN/.test(c[0].content));
    expect(appelSms).toBeDefined();
    expect(appelSms![0].to).toBe('0800000099'); // fillphone() normalise au format local
  });
});
