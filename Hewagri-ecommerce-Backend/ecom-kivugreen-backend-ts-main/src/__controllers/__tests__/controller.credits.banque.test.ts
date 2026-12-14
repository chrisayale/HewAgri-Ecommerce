import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.banks', () => ({ Banks: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));

import { __controllersCredits } from '../controller.credits';
import { Banks } from '../../__models/model.banks';
import { Credits } from '../../__models/model.credits';

function bankRow(data: Record<string, any>) {
  const instance: any = new (Banks as any)();
  instance.toJSON = () => data;
  return instance;
}

function creditRow(data: Record<string, any>) {
  return { toJSON: () => data };
}

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.credits.listPourBanque (espace banque - cross-coopérative)', () => {
  it("403 si l'appelant n'est responsable d'aucune banque", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(null);
    const req = { currentuser: { __id: 1 }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.listPourBanque(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(Credits.findAll).not.toHaveBeenCalled();
  });

  it('liste toutes les coopératives (pas de filtre id_cooperative) pour une banque reconnue', async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
    (Credits.findAll as jest.Mock).mockResolvedValue([creditRow({ id: 1 }), creditRow({ id: 2 })]);
    const req = { currentuser: { __id: 1 }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.listPourBanque(req, res);

    const call = (Credits.findAll as jest.Mock).mock.calls[0][0];
    expect(call.where).toEqual({});
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('applique le filtre ?status= quand fourni', async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
    (Credits.findAll as jest.Mock).mockResolvedValue([]);
    const req = { currentuser: { __id: 1 }, query: { status: '0' } } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.listPourBanque(req, res);

    const call = (Credits.findAll as jest.Mock).mock.calls[0][0];
    expect(call.where).toEqual({ status: 0 });
  });

  describe('visibilité par ciblage bancaire (banques_cibles) - voir helper.creditrequest.ts', () => {
    it('voit les demandes sans ciblage (null) ET celles qui la ciblent explicitement', async () => {
      (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
      (Credits.findAll as jest.Mock).mockResolvedValue([
        creditRow({ id: 1, banques_cibles: null }),
        creditRow({ id: 2, banques_cibles: [3, 9] }),
      ]);
      const req = { currentuser: { __id: 1 }, query: {} } as unknown as Request;
      const res = mockRes();

      await __controllersCredits.listPourBanque(req, res);

      const payload = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(payload.rows.map((r: any) => r.id)).toEqual([1, 2]);
    });

    it("ne voit JAMAIS une demande ciblée exclusivement vers d'autres banques", async () => {
      (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
      (Credits.findAll as jest.Mock).mockResolvedValue([
        creditRow({ id: 1, banques_cibles: [9, 11] }),
      ]);
      const req = { currentuser: { __id: 1 }, query: {} } as unknown as Request;
      const res = mockRes();

      await __controllersCredits.listPourBanque(req, res);

      const payload = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(payload.rows).toHaveLength(0);
    });
  });
});

describe('controller.credits.dashboardBanque (statistiques - demandes/montants CDF-USD/statuts)', () => {
  it("403 si l'appelant n'est responsable d'aucune banque", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(null);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.dashboardBanque(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('agrège les compteurs par statut et les montants validés par devise', async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
    (Credits.findAll as jest.Mock).mockResolvedValue([
      { toJSON: () => ({ status: 0, montant: 1000, currency: 'CDF' }) },
      { toJSON: () => ({ status: 1, montant: 5000, currency: 'CDF' }) },
      { toJSON: () => ({ status: 1, montant: 10, currency: 'USD' }) },
      { toJSON: () => ({ status: 3, montant: 2000, currency: 'CDF' }) },
    ]);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.dashboardBanque(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.total).toBe(4);
    expect(payload.par_statut).toEqual({ en_attente: 1, validees: 2, en_examen: 0, rejetees: 1 });
    expect(payload.montants_valides).toEqual({ CDF: 5000, USD: 10 });
  });

  it("exclut du total les demandes ciblées exclusivement vers d'autres banques", async () => {
    (Banks.findOne as jest.Mock).mockResolvedValue(bankRow({ id: 3 }));
    (Credits.findAll as jest.Mock).mockResolvedValue([
      creditRow({ status: 0, montant: 1000, currency: 'CDF', banques_cibles: null }),
      creditRow({ status: 0, montant: 2000, currency: 'CDF', banques_cibles: [9] }),
    ]);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllersCredits.dashboardBanque(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.total).toBe(1);
    expect(payload.par_statut.en_attente).toBe(1);
  });
});
