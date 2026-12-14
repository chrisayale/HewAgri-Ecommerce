import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAndCountAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.partenaires', () => ({ Partenaires: mockModel() }));
jest.mock('../../__models', () => ({ Users: mockModel() }));
jest.mock('../../__helpers/helper.passwords', () => ({ hashPWD: jest.fn().mockResolvedValue('hashed-pin') }));
jest.mock('../../__services/serives.all', () => ({
  Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }), addRoleToUser: jest.fn(({ cb }: any) => cb(undefined, { code: 200 })) },
}));

import { __controllerPartenaires } from '../controller.partenaires';
import { Partenaires } from '../../__models/model.partenaires';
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
  const instance: any = new (Partenaires as any)();
  instance.toJSON = () => data;
  instance.update = jest.fn().mockResolvedValue(true);
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.partenaires.demande (POST public /partenaires/partenaire/demande)', () => {
  it("crée une ligne 'en_attente'", async () => {
    (Partenaires.create as jest.Mock).mockResolvedValue(row({ id: 1, statut: 'en_attente' }));
    const req = { body: { nom: 'ONG Agri+', type: 'ong', phone: '0810000000' } } as unknown as Request;
    const res = mockRes();

    await __controllerPartenaires.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect((Partenaires.create as jest.Mock).mock.calls[0][0].statut).toBe('en_attente');
  });

  it('406 si le nom est manquant', async () => {
    const req = { body: { type: 'ong' } } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.demande(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.partenaires.validerEtCreerCompte', () => {
  it('crée un compte (PIN + SMS) quand un téléphone est fourni', async () => {
    const partenaire = row({ statut: 'en_attente', phone: '0810000000', email: 'x@ong.cd', nom: 'ONG Agri+', id_responsable: null });
    (Partenaires.findOne as jest.Mock).mockResolvedValue(partenaire);
    (Users.create as jest.Mock).mockResolvedValue({ id: 50 });

    const req = { params: { idpartenaire: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.validerEtCreerCompte(req, res);
    await new Promise(process.nextTick);

    expect(Users.create).toHaveBeenCalled();
    expect(Services.addRoleToUser).toHaveBeenCalledWith(expect.objectContaining({ inputs: { idroles: [7], iduser: 50 } }));
    expect(partenaire.update).toHaveBeenCalledWith(expect.objectContaining({ id_responsable: 50, statut: 'active' }));
    expect(Services.onSendSMS).toHaveBeenCalled();
  });

  it("valide SANS compte quand aucun téléphone n'est fourni (si applicable)", async () => {
    const partenaire = row({ statut: 'en_attente', phone: null, nom: 'ONG Agri+', id_responsable: null });
    (Partenaires.findOne as jest.Mock).mockResolvedValue(partenaire);

    const req = { params: { idpartenaire: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.validerEtCreerCompte(req, res);

    expect(Users.create).not.toHaveBeenCalled();
    expect(partenaire.update).toHaveBeenCalledWith({ statut: 'active', motif_rejet: null });
  });

  it('406 si la demande a déjà été rejetée', async () => {
    (Partenaires.findOne as jest.Mock).mockResolvedValue(row({ statut: 'rejetee', phone: '0810000000', id_responsable: null }));
    const req = { params: { idpartenaire: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.validerEtCreerCompte(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.partenaires.rejeter / activerDesactiver', () => {
  it('rejeter() : 406 si la demande a déjà été traitée', async () => {
    (Partenaires.findOne as jest.Mock).mockResolvedValue(row({ statut: 'active' }));
    const req = { params: { idpartenaire: '1' }, body: { motif_rejet: 'x' } } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.rejeter(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('activerDesactiver() : bascule active -> inactive', async () => {
    const partenaire = row({ statut: 'active' });
    (Partenaires.findOne as jest.Mock).mockResolvedValue(partenaire);
    const req = { params: { idpartenaire: '1' } } as unknown as Request;
    const res = mockRes();
    await __controllerPartenaires.activerDesactiver(req, res);
    expect(partenaire.update).toHaveBeenCalledWith({ statut: 'inactive' });
  });
});
