import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAndCountAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.banks', () => ({ Banks: mockModel() }));
jest.mock('../../__models', () => ({ Users: mockModel() }));
jest.mock('../../__helpers/helper.passwords', () => ({ hashPWD: jest.fn().mockResolvedValue('hashed-pin') }));
jest.mock('../../__services/serives.all', () => ({
  Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }), addRoleToUser: jest.fn(({ cb }: any) => cb(undefined, { code: 200 })) },
}));

import { __controllerBanks } from '../controller.banks';
import { Banks } from '../../__models/model.banks';
import { Users } from '../../__models';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>) {
  const instance: any = new (Banks as any)();
  instance.toJSON = () => data;
  instance.update = jest.fn().mockResolvedValue(true);
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.banks.demande (POST public /banks/bank/demande)', () => {
  it("crée une ligne 'en_attente' sans compte de connexion", async () => {
    (Banks.create as jest.Mock).mockResolvedValue(row({ id: 1, statut: 'en_attente' }));
    const req = { body: { bank: 'Rawbank', email: 'contact@rawbank.cd', phone: '0810000000' } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    const payload = (Banks.create as jest.Mock).mock.calls[0][0];
    expect(payload.statut).toBe('en_attente');
  });

  it('rejette une demande incomplète (406)', async () => {
    const req = { body: { bank: 'Rawbank' } } as unknown as Request;
    const res = mockRes();
    await __controllerBanks.demande(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Banks.create).not.toHaveBeenCalled();
  });
});

describe('controller.banks.creerCompte (super_admin : PIN + SMS)', () => {
  it('crée le Users responsable, envoie le SMS identifiant+PIN et active la banque', async () => {
    const banque = row({ statut: 'en_attente', phone: '0810000000', email: 'contact@rawbank.cd', bank: 'Rawbank', id_responsable: null });
    (Banks.findOne as jest.Mock).mockResolvedValue(banque);
    (Users.create as jest.Mock).mockResolvedValue({ id: 99 });

    const req = { params: { idbank: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.creerCompte(req, res);
    await new Promise(process.nextTick);

    expect(Users.create).toHaveBeenCalled();
    expect(Services.addRoleToUser).toHaveBeenCalledWith(expect.objectContaining({ inputs: { idroles: [6], iduser: 99 } }));
    expect(banque.update).toHaveBeenCalledWith(expect.objectContaining({ id_responsable: 99, statut: 'active' }));
    expect(Services.onSendSMS).toHaveBeenCalledWith(expect.objectContaining({ to: '0810000000' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("409 si la banque a déjà un compte de connexion", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(row({ statut: 'active', id_responsable: 42, phone: '0810000000' }));
    const req = { params: { idbank: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.creerCompte(req, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(Users.create).not.toHaveBeenCalled();
  });

  it('406 si la demande a déjà été rejetée', async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(row({ statut: 'rejetee', id_responsable: null, phone: '0810000000' }));
    const req = { params: { idbank: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.creerCompte(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.banks.rejeter', () => {
  it('rejette une demande en_attente avec motif', async () => {
    const banque = row({ statut: 'en_attente' });
    (Banks.findOne as jest.Mock).mockResolvedValue(banque);
    const req = { params: { idbank: '1' }, body: { motif_rejet: 'Documents incomplets' } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.rejeter(req, res);

    expect(banque.update).toHaveBeenCalledWith({ statut: 'rejetee', motif_rejet: 'Documents incomplets' });
  });

  it("406 si la demande n'est plus en_attente (déjà traitée)", async () => {
    const banque = row({ statut: 'active' });
    (Banks.findOne as jest.Mock).mockResolvedValue(banque);
    const req = { params: { idbank: '1' }, body: { motif_rejet: 'x' } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.rejeter(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(banque.update).not.toHaveBeenCalled();
  });
});

describe('controller.banks.activerDesactiver', () => {
  it('bascule active -> inactive', async () => {
    const banque = row({ statut: 'active' });
    (Banks.findOne as jest.Mock).mockResolvedValue(banque);
    const req = { params: { idbank: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.activerDesactiver(req, res);

    expect(banque.update).toHaveBeenCalledWith({ statut: 'inactive' });
  });

  it("refuse si statut 'en_attente' (pas encore de compte)", async () => {
    const banque = row({ statut: 'en_attente' });
    (Banks.findOne as jest.Mock).mockResolvedValue(banque);
    const req = { params: { idbank: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.activerDesactiver(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.banks.moncompte (espace banque e-commerce)', () => {
  it("retourne la banque dont id_responsable = l'appelant", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(row({ id: 1, bank: 'Rawbank' }));
    const req = { currentuser: { __id: 99 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.moncompte(req, res);

    expect(Banks.findOne).toHaveBeenCalledWith({ where: { id_responsable: 99 } });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("404 si l'appelant n'est responsable d'aucune banque", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(null);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.moncompte(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});
