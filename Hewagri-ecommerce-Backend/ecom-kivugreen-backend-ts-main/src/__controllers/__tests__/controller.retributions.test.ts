import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.retributions', () => ({ Retributions: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { uploadfile: jest.fn(), enregistrerAudit: jest.fn().mockResolvedValue(undefined) } }));

import { __controllerRetributions } from '../controller.retributions';
import { Retributions } from '../../__models/model.retributions';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(Model: any, data: Record<string, any>) {
  const instance: any = new Model();
  instance.toJSON = () => data;
  instance.update = jest.fn().mockImplementation(async (patch: any) => Object.assign(data, patch));
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.retributions.recapitulatif - solde restant dû au membre', () => {
  it('calcule le total dû, déjà payé et le solde restant', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(row(Hasmembers, { id: 1, TblEcomUserId: 7 }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
      row(Historiquesmembersstocks, { montant_net_producteur: 10000, currency: 'CDF' }),
    ]);
    (Retributions.findAll as jest.Mock).mockResolvedValue([
      row(Retributions, { montant: 3000, currency: 'CDF', statut: 'reussi' }),
    ]);

    const req = { params: { id_membre: '7' } } as unknown as Request;
    const res = mockRes();
    await __controllerRetributions.recapitulatif(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.recapitulatif.CDF.total_du).toBe(10000);
    expect(payload.recapitulatif.CDF.total_deja_paye).toBe(3000);
    expect(payload.recapitulatif.CDF.solde_restant).toBe(7000);
  });

  it('404 si le membre est introuvable', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { id_membre: '999' } } as unknown as Request;
    const res = mockRes();
    await __controllerRetributions.recapitulatif(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('controller.retributions.creerCash - validation + procuration', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      params: { id_membre: '7' },
      body: { id_cooperative: 5, montant: 20000, currency: 'CDF' },
      files: {},
      currentuser: { __id: 1 },
      ...overrides,
    } as unknown as Request;
  }

  it('crée une rétribution cash simple sans procuration', async () => {
    (Retributions.create as jest.Mock).mockResolvedValue(row(Retributions, { id: 1 }));
    const res = mockRes();
    await __controllerRetributions.creerCash(fakeReq(), res);
    expect(Retributions.create).toHaveBeenCalledWith(expect.objectContaining({ mode: 'cash', statut: 'reussi', est_retrait_tiers: false }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("406 si retrait par un tiers sans nom du mandataire", async () => {
    const res = mockRes();
    await __controllerRetributions.creerCash(
      fakeReq({ body: { id_cooperative: 5, montant: 20000, est_retrait_tiers: true }, files: { photo_mandataire: { name: 'p.jpg' }, image_procuration: { name: 'proc.jpg' } } }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Retributions.create).not.toHaveBeenCalled();
  });

  it('crée une rétribution cash par procuration avec toutes les preuves uploadées', async () => {
    (Services.uploadfile as jest.Mock)
      .mockResolvedValueOnce({ code: 200, data: { fullpath: 'as_retributions/photo.jpg' } })
      .mockResolvedValueOnce({ code: 200, data: { fullpath: 'as_retributions/procuration.jpg' } });
    (Retributions.create as jest.Mock).mockResolvedValue(row(Retributions, { id: 2 }));

    const res = mockRes();
    await __controllerRetributions.creerCash(
      fakeReq({
        body: { id_cooperative: 5, montant: 20000, est_retrait_tiers: true, nom_mandataire: 'Jean Kabila' },
        files: { photo_mandataire: { name: 'p.jpg' }, image_procuration: { name: 'proc.jpg' } },
      }),
      res
    );

    expect(Retributions.create).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'cash', est_retrait_tiers: true, nom_mandataire: 'Jean Kabila',
      photo_mandataire_url: 'as_retributions/photo.jpg', image_procuration_url: 'as_retributions/procuration.jpg',
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.retributions.creerMobileMoney - validation + capture + unicité', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      params: { id_membre: '7' },
      body: { id_cooperative: 5, montant: 15000, currency: 'CDF', telephone_destinataire: '+243800000000', numero_transaction: 'TX-1' },
      files: { capture_ecran: { name: 'preuve.jpg' } },
      currentuser: { __id: 1 },
      ...overrides,
    } as unknown as Request;
  }

  it("406 sans capture d'écran", async () => {
    const res = mockRes();
    await __controllerRetributions.creerMobileMoney(fakeReq({ files: {} }), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Retributions.create).not.toHaveBeenCalled();
  });

  it('409 si le numéro de transaction existe déjà', async () => {
    (Retributions.findOne as jest.Mock).mockResolvedValue(row(Retributions, { id: 1, numero_transaction: 'TX-1' }));
    const res = mockRes();
    await __controllerRetributions.creerMobileMoney(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(Services.uploadfile).not.toHaveBeenCalled();
  });

  it('crée la rétribution mobile money avec la capture uploadée', async () => {
    (Retributions.findOne as jest.Mock).mockResolvedValue(null);
    (Services.uploadfile as jest.Mock).mockResolvedValue({ code: 200, data: { filename: 'preuve.jpg', fullpath: 'as_retributions/preuve.jpg' } });
    (Retributions.create as jest.Mock).mockResolvedValue(row(Retributions, { id: 10 }));

    const res = mockRes();
    await __controllerRetributions.creerMobileMoney(fakeReq(), res);

    expect(Retributions.create).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'mobile_money', statut: 'reussi', numero_transaction: 'TX-1', capture_ecran_url: 'as_retributions/preuve.jpg',
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
