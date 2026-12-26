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
jest.mock('../../__models', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.depensesproduction', () => ({ DepensesProduction: mockModel() }));
jest.mock('../../__models/model.retributions', () => ({ Retributions: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../controller.cooperatives', () => ({
  __controllerCooperatives: { dashboard: jest.fn((req: any, res: any) => res.status(200).json({ data: 'dashboard-delegue', idcooperative: req.params.idcooperative })) },
}));

import { __controllerBanks } from '../controller.banks';
import { Banks } from '../../__models/model.banks';
import { Users } from '../../__models';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Credits } from '../../__models/model.credits';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { DepensesProduction } from '../../__models/model.depensesproduction';
import { Retributions } from '../../__models/model.retributions';
import { Configs } from '../../__models/model.configs';
import { __controllerCooperatives } from '../controller.cooperatives';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function instanceOf(Model: any, data: Record<string, any>) {
  const row: any = new Model();
  row.toJSON = () => data;
  return row;
}

beforeEach(() => {
  jest.clearAllMocks();
  (Retributions.findAll as jest.Mock).mockResolvedValue([]);
  (Configs.findOne as jest.Mock).mockResolvedValue(instanceOf(Configs, { taux_change: 2800 }));
});

describe('controller.banks.scanQr - contrôle d\'accès banque', () => {
  it("403 si l'appelant n'est responsable d'aucune banque", async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([]);
    const req = { params: { code: 'ABC123' }, query: {}, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.scanQr(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(Cooperatives.findOne).not.toHaveBeenCalled();
  });
});

describe('controller.banks.scanQr - carte coopérative', () => {
  it('délègue à __controllerCooperatives.dashboard quand le code correspond à un num_enregistrement', async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([instanceOf(Banks, { id: 9, statut: 'active' })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(instanceOf(Cooperatives, { id: 42, num_enregistrement: '123456789012' }));

    const req = { params: { code: '123456789012' }, query: {}, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.scanQr(req, res);

    expect(__controllerCooperatives.dashboard).toHaveBeenCalled();
    expect((req.params as any).idcooperative).toBe('42');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(Hasmembers.findOne).not.toHaveBeenCalled();
  });
});

describe('controller.banks.scanQr - carte agriculteur (multi-coopératives)', () => {
  it("retourne uniquement les coopératives dont l'agriculteur est membre, jamais une autre", async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([instanceOf(Banks, { id: 9, statut: 'active' })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(instanceOf(Hasmembers, { TblEcomUserId: 77, carte: 'CARTE-77' }));
    (Users.findOne as jest.Mock).mockResolvedValue(instanceOf(Users, { id: 77, nom: 'Mukeba', postnom: 'Jean', phone: '+243800000001' }));
    (Hasmembers.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Hasmembers, { TblEcomCooperativeId: 5, statut: 'active', est_principale: true, is_payed: 1, date_adhesion: '2024-01-01' }),
      instanceOf(Hasmembers, { TblEcomCooperativeId: 6, statut: 'active', est_principale: false, is_payed: 0, date_adhesion: '2025-01-01' }),
    ]);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Cooperatives, { id: 5, cooperative: 'Coop A', sigle: 'CA' }),
      instanceOf(Cooperatives, { id: 6, cooperative: 'Coop B', sigle: 'CB' }),
    ]);
    (Credits.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Credits, { id: 1, id_cooperative: 5, montant: 1000, currency: 'CDF', status: 1, statut_remboursement: 'solde' }),
    ]);
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([]);
    (DepensesProduction.findAll as jest.Mock).mockResolvedValue([]);

    const req = { params: { code: 'CARTE-77' }, query: {}, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.scanQr(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.type).toBe('agriculteur');
    expect(payload.cooperatives).toHaveLength(2);
    expect(payload.cooperatives.map((c: any) => c.cooperative.id).sort()).toEqual([5, 6]);
    // Jamais une coopérative absente de ses adhésions (ex. id 7, non membre).
    expect(payload.cooperatives.some((c: any) => c.cooperative.id === 7)).toBe(false);
  });

  it('expose cashflow_bancable (agrégé, toutes coopératives, sans double comptage) et le DSCR bancable sur la demande en attente', async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(instanceOf(Hasmembers, { TblEcomUserId: 77, carte: 'CARTE-77' }));
    (Users.findOne as jest.Mock).mockResolvedValue(instanceOf(Users, { id: 77, nom: 'Mukeba' }));
    (Hasmembers.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Hasmembers, { TblEcomCooperativeId: 5, statut: 'active', est_principale: true, is_payed: 1, date_adhesion: '2024-01-01' }),
    ]);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([instanceOf(Cooperatives, { id: 5, cooperative: 'Coop A' })]);
    (Credits.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Credits, { id: 2, id_cooperative: 5, montant: 4000, currency: 'CDF', status: 0, periode_remboursement: 8, campagne: 'B', annee: 2026 }),
    ]);
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Historiquesmembersstocks, { date_production: '2026-03-01', montant_cdf: 10000, montant_commission_kivugreen: 0, montant_commission_cooperative: 0 }),
    ]);
    (DepensesProduction.findAll as jest.Mock).mockResolvedValue([]);
    // Rétribution reçue pour CETTE MÊME livraison : ne doit JAMAIS s'additionner
    // aux encaissements bancables (double comptage), juste informatif à part.
    (Retributions.findAll as jest.Mock).mockResolvedValue([instanceOf(Retributions, { montant: 10000, createdAt: '2026-03-05' })]);

    const req = { params: { code: 'CARTE-77' }, query: {}, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();
    await __controllerBanks.scanQr(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.cashflow_bancable.cash_flow_net_cumule_cdf).toBe(10000);
    expect(payload.total_retributions_recues_cdf).toBe(10000);
    expect(payload.credit_en_attente).toEqual({ id: 2, montant: 4000, currency: 'CDF', periode_remboursement: 8 });
    // échéance/saison = 4000 / (8/4) = 2000 ; DSCR = 10000/2000 = 5 => 'solide'.
    expect(payload.dscr_bancable.dscr).toBe(5);
    expect(payload.dscr_bancable.niveau).toBe('solide');
  });

  it('convertit les crédits en USD dans le cash flow et dans le ratio de remboursement', async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([instanceOf(Banks, { id: 9, statut: 'active' })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(instanceOf(Hasmembers, { TblEcomUserId: 77, carte: 'CARTE-77' }));
    (Users.findOne as jest.Mock).mockResolvedValue(instanceOf(Users, { id: 77 }));
    (Hasmembers.findAll as jest.Mock).mockResolvedValue([instanceOf(Hasmembers, { TblEcomCooperativeId: 5 })]);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([instanceOf(Cooperatives, { id: 5 })]);
    (Credits.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Credits, { id: 3, id_cooperative: 5, montant: 100, currency: 'USD', status: 0, periode_remboursement: 4 }),
      instanceOf(Credits, { id: 2, id_cooperative: 5, montant: 10, currency: 'USD', status: 1, statut_remboursement: 'en_cours', campagne: 'A', annee: 2026 }),
    ]);
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([instanceOf(Historiquesmembersstocks, { date_production: '2026-03-01', montant_cdf: 1000000 })]);
    (DepensesProduction.findAll as jest.Mock).mockResolvedValue([]);
    const res = mockRes();
    await __controllerBanks.scanQr({ params: { code: 'CARTE-77' }, query: {}, currentuser: { __id: 1 } } as unknown as Request, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.cashflow_bancable.total_decaissements_cdf).toBe(28000);
    expect(payload.dscr_bancable.echeance_par_saison_cdf).toBe(280000);
    expect(payload.cooperatives[0].cashflow.total_credits_saison).toBe(308000);
  });

  it('retire du ratio les mensualités à venir, même quand aucune n\'est encore échue', async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([instanceOf(Banks, { id: 9, statut: 'active' })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(instanceOf(Hasmembers, { TblEcomUserId: 77, carte: 'CARTE-77' }));
    (Users.findOne as jest.Mock).mockResolvedValue(instanceOf(Users, { id: 77 }));
    (Hasmembers.findAll as jest.Mock).mockResolvedValue([]);
    (Credits.findAll as jest.Mock).mockResolvedValue([
      instanceOf(Credits, { id: 3, montant: 1000, currency: 'CDF', status: 0, periode_remboursement: 4 }),
      instanceOf(Credits, { id: 2, montant: 12000, currency: 'CDF', status: 1, statut_remboursement: 'en_cours', periode_remboursement: 12, date_validation: new Date() }),
    ]);
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([instanceOf(Historiquesmembersstocks, { date_production: '2026-03-01', montant_cdf: 10000 })]);
    (DepensesProduction.findAll as jest.Mock).mockResolvedValue([]);
    const res = mockRes();
    await __controllerBanks.scanQr({ params: { code: 'CARTE-77' }, query: {}, currentuser: { __id: 1 } } as unknown as Request, res);
    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.cashflow_bancable.dette).toMatchObject({ total_cdf: 12000, a_venir_cdf: 12000, prochaine_echeance_cdf: 1000 });
    expect(payload.dscr_bancable.dscr).toBe(6); // (10000 - 4 x 1000) / 1000
  });

  it('404 si le code ne correspond ni à une coopérative ni à une carte membre', async () => {
    (Banks.findAll as jest.Mock).mockResolvedValue([instanceOf(Banks, { id: 9, statut: 'active' })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(null);

    const req = { params: { code: 'inconnu' }, query: {}, currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();

    await __controllerBanks.scanQr(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});
