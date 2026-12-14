import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.depensesproduction', () => ({ DepensesProduction: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }));

import { __controllerDepensesProduction } from '../controller.depensesproduction';
import { DepensesProduction } from '../../__models/model.depensesproduction';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Credits } from '../../__models/model.credits';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>) { return { toJSON: () => data }; }

describe('controller.depensesproduction', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('add', () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        body: { id_user: 42, poste: 'semences_plants', montant: 5000, annee: 2026, campagne: 'A' },
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it('le membre lui-même peut déclarer sa propre dépense (espace agriculteur e-commerce)', async () => {
      (Hasmembers.findOne as jest.Mock).mockResolvedValue(row({ id: 1 }));
      (DepensesProduction.create as jest.Mock).mockResolvedValue(row({ id: 9 }));
      const res = mockRes();

      await __controllerDepensesProduction.add(fakeReq({ body: { id_user: 42, poste: 'semences_plants', montant: 5000, annee: 2026, id_cooperative: 5 }, currentuser: { __id: 42, roles: [5] } }), res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(DepensesProduction.create).toHaveBeenCalledWith(expect.objectContaining({ TblEcomUserId: 42, TblEcomCooperativeId: 5, poste: 'semences_plants' }));
    });

    it('un manager de coopérative peut déclarer une dépense pour UN DE SES membres', async () => {
      (Hasmembers.findOne as jest.Mock).mockResolvedValue(row({ id: 1 }));
      (DepensesProduction.create as jest.Mock).mockResolvedValue(row({ id: 9 }));
      const res = mockRes();

      await __controllerDepensesProduction.add(fakeReq(), res);

      expect(Hasmembers.findOne).toHaveBeenCalledWith({ where: { TblEcomUserId: 42, TblEcomCooperativeId: 5 } });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("403 : un agent/livreur (rôle 4) ne peut pas déclarer une dépense pour un AUTRE membre", async () => {
      const res = mockRes();
      await __controllerDepensesProduction.add(fakeReq({ currentuser: { __id: 1, roles: [4], id_cooperative: 5 } }), res);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(DepensesProduction.create).not.toHaveBeenCalled();
    });

    it("404-équivalent (403) : rejette si le membre n'appartient pas à la coopérative visée (isolation)", async () => {
      (Hasmembers.findOne as jest.Mock).mockResolvedValue(null);
      const res = mockRes();
      await __controllerDepensesProduction.add(fakeReq(), res);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(DepensesProduction.create).not.toHaveBeenCalled();
    });

    it('rejette un poste de dépense invalide', async () => {
      const res = mockRes();
      await __controllerDepensesProduction.add(fakeReq({ body: { id_user: 42, poste: 'voyage', montant: 5000, annee: 2026 } }), res);
      expect(res.status).toHaveBeenCalledWith(406);
    });

    it('rejette un montant <= 0', async () => {
      const res = mockRes();
      await __controllerDepensesProduction.add(fakeReq({ body: { id_user: 42, poste: 'semences_plants', montant: 0, annee: 2026 } }), res);
      expect(res.status).toHaveBeenCalledWith(406);
    });
  });

  describe('cashflow', () => {
    it('agrège revenus nets, dépenses et crédits de la saison en un cash flow', async () => {
      (Historiquesmembersstocks as any).belongsTo = jest.fn();
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
        row({ montant_cdf: 100000, montant_commission_kivugreen: 5000, montant_commission_cooperative: 10000 }),
      ]);
      (DepensesProduction.findAll as jest.Mock).mockResolvedValue([row({ poste: 'semences_plants', montant: 20000 })]);
      (Credits.findAll as jest.Mock).mockResolvedValue([row({ montant: 10000 })]);

      const req = {
        params: { id_user: '42' },
        query: { annee: '2026', campagne: 'A' },
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
      } as unknown as Request;
      const res = mockRes();

      await __controllerDepensesProduction.cashflow(req, res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.total_revenus_net).toBe(85000);
      expect(body.total_depenses).toBe(20000);
      expect(body.total_credits_saison).toBe(10000);
      expect(body.cash_flow_net).toBe(55000);
    });

    it("403 un manager d'une AUTRE coopérative ne peut pas consulter le cash flow d'un membre qui n'est pas le sien", async () => {
      const req = {
        params: { id_user: '42' },
        query: { annee: '2026' },
        currentuser: { __id: 1, roles: [4], id_cooperative: 5 },
      } as unknown as Request;
      const res = mockRes();

      await __controllerDepensesProduction.cashflow(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });
});
