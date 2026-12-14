import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.reversements', () => ({ Reversements: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.controlequalite', () => ({ ControleQualites: mockModel({ count: jest.fn() }) }));
jest.mock('../../__services/serives.all', () => ({ Services: { uploadfile: jest.fn(), enregistrerAudit: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../../__services/services.payements', () => ({ Payements: { pay: jest.fn() } }));

import { __controllerReversements } from '../controller.reversements';
import { Reversements } from '../../__models/model.reversements';
import { Commandes } from '../../__models/model.commandes';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Configs } from '../../__models/model.configs';
import { ControleQualites } from '../../__models/model.controlequalite';
import { Services } from '../../__services/serives.all';
import { Payements } from '../../__services/services.payements';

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

beforeEach(() => {
  jest.clearAllMocks();
  (ControleQualites.count as jest.Mock).mockResolvedValue(0);
});

describe('controller.reversements.recapitulatif - solde restant dû', () => {
  it('calcule le net dû à la coopérative et le solde restant après reversements réussis', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { id: 5 }));
    (Commandes.findAll as jest.Mock).mockResolvedValue([
      row(Commandes, { prix_total: 10000, montant_commission_kivugreen: 500, montant_net_cooperative: 9500, currency: 'CDF' }),
    ]);
    (Reversements.findAll as jest.Mock).mockResolvedValue([
      row(Reversements, { montant: 4000, currency: 'CDF', statut: 'reussi' }),
    ]);
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: true }));

    const req = { params: { idcooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllerReversements.recapitulatif(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.recapitulatif.CDF.total_net_cooperative).toBe(9500);
    expect(payload.recapitulatif.CDF.total_deja_paye).toBe(4000);
    expect(payload.recapitulatif.CDF.solde_restant).toBe(5500);
    expect(payload.reversement_api_actif).toBe(true);
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { idcooperative: '999' } } as unknown as Request;
    const res = mockRes();
    await __controllerReversements.recapitulatif(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('controller.reversements.creerManuel - validation + capture + unicité', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      body: { id_cooperative: 5, montant: 50000, currency: 'CDF', operateur: 'Orange Money', numero_transaction: 'TX-1' },
      files: { capture_ecran: { name: 'preuve.jpg' } },
      currentuser: { __id: 1 },
      ...overrides,
    } as unknown as Request;
  }

  it('406 sans capture d\'écran', async () => {
    const res = mockRes();
    await __controllerReversements.creerManuel(fakeReq({ files: {} }), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Reversements.create).not.toHaveBeenCalled();
  });

  it('406 avec un opérateur invalide', async () => {
    const res = mockRes();
    await __controllerReversements.creerManuel(fakeReq({ body: { id_cooperative: 5, montant: 1000, operateur: 'PayPal', numero_transaction: 'TX-1' } }), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('409 si le numéro de transaction existe déjà', async () => {
    (Reversements.findOne as jest.Mock).mockResolvedValue(row(Reversements, { id: 1, numero_transaction: 'TX-1' }));
    const res = mockRes();
    await __controllerReversements.creerManuel(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(Services.uploadfile).not.toHaveBeenCalled();
  });

  it('crée le reversement manuel avec la capture uploadée', async () => {
    (Reversements.findOne as jest.Mock).mockResolvedValue(null);
    (Services.uploadfile as jest.Mock).mockResolvedValue({ code: 200, data: { filename: 'preuve.jpg', fullpath: 'as_reversements/preuve.jpg' } });
    (Reversements.create as jest.Mock).mockResolvedValue(row(Reversements, { id: 10 }));

    const res = mockRes();
    await __controllerReversements.creerManuel(fakeReq(), res);

    expect(Reversements.create).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'manuel', statut: 'reussi', numero_transaction: 'TX-1', capture_ecran_url: 'as_reversements/preuve.jpg',
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.reversements.lancerAutomatique - API activable', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      body: { id_cooperative: 5, montant: 20000, currency: 'CDF' },
      currentuser: { __id: 1 },
      ...overrides,
    } as unknown as Request;
  }

  it("406 si l'API de reversement n'est pas active (Configs.reversement_api_actif)", async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: false }));
    const res = mockRes();
    await __controllerReversements.lancerAutomatique(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Reversements.create).not.toHaveBeenCalled();
  });

  it('lance le paiement via le rail FlexPay vers le numéro Mobile Money business de la coopérative', async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: true }));
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { mobile_money: [{ operateur: 'Orange Money', numero: '+243800000000' }] }));
    (Reversements.create as jest.Mock).mockResolvedValue(row(Reversements, { id: 11 }));
    (Payements.pay as jest.Mock).mockResolvedValue({ code: 200, data: {} });

    const res = mockRes();
    await __controllerReversements.lancerAutomatique(fakeReq(), res);

    expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ phone: '+243800000000', amount: 20000 }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('marque le reversement "echoue" si le rail de paiement échoue', async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: true }));
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { mobile_money: [{ numero: '+243800000000' }] }));
    const reversement = row(Reversements, { id: 11 });
    (Reversements.create as jest.Mock).mockResolvedValue(reversement);
    (Payements.pay as jest.Mock).mockRejectedValue(new Error('Timeout opérateur'));

    const res = mockRes();
    await __controllerReversements.lancerAutomatique(fakeReq(), res);

    expect(reversement.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'echoue' }));
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it("406 si la coopérative n'a aucun numéro Mobile Money/téléphone enregistré", async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: true }));
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { mobile_money: [], phone: null }));
    const res = mockRes();
    await __controllerReversements.lancerAutomatique(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it("406 si un contrôle qualité/quantité bloquant existe pour cette coopérative (décaissement conditionné)", async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { reversement_api_actif: true }));
    (ControleQualites.count as jest.Mock).mockResolvedValue(1);
    const res = mockRes();
    await __controllerReversements.lancerAutomatique(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Reversements.create).not.toHaveBeenCalled();
  });
});

describe('controller.reversements.creerManuel - conditionné par le contrôle qualité/quantité', () => {
  it('406 si un contrôle qualité/quantité bloquant existe pour cette coopérative', async () => {
    (ControleQualites.count as jest.Mock).mockResolvedValue(2);
    const res = mockRes();
    await __controllerReversements.creerManuel({
      body: { id_cooperative: 5, montant: 50000, currency: 'CDF', operateur: 'Orange Money', numero_transaction: 'TX-1' },
      files: { capture_ecran: { name: 'preuve.jpg' } },
      currentuser: { __id: 1 },
    } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Reversements.create).not.toHaveBeenCalled();
  });
});
