import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__services/services.payements', () => ({
  Payements: { pay: jest.fn(), checkBrut: jest.fn() },
}));

import { __controllerCarteCooperative } from '../controller.cartecooperative';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Configs } from '../../__models/model.configs';
import { Payements } from '../../__services/services.payements';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>, extra: Record<string, any> = {}) {
  return { toJSON: () => data, update: jest.fn().mockResolvedValue(true), ...extra };
}

describe('controller.cartecooperative', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('commander - achat de carte coopérative (FlexPay CDF/USD)', () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        body: { devise: 'CDF', mode_numero: 'moi' },
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it("409 si la coopérative a déjà une carte ACTIVE (bloque le doublon de commande)", async () => {
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({
        date_achat_carte: '2026-01-01', date_expiration_carte: '2099-01-01', phone: '+243800000001',
      }));

      const res = mockRes();
      await __controllerCarteCooperative.commander(fakeReq(), res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(Payements.pay).not.toHaveBeenCalled();
    });

    it("lance FlexPay en CDF avec le numéro de la coopérative (mode 'moi'), prix distinct de la carte membre", async () => {
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ date_achat_carte: null, date_expiration_carte: null, phone: '+243800000001' }));
      ((Configs as any).findOne as jest.Mock).mockResolvedValue(row({ taux_change: 2800, prix_carte_cooperative: 15000, prix_carte_membre: 5000 }));
      (Payements.pay as jest.Mock).mockResolvedValue({ code: 200, data: {} });

      const res = mockRes();
      await __controllerCarteCooperative.commander(fakeReq(), res);

      expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ phone: '+243800000001', currency: 'CDF', amount: 15000 }));
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("convertit en USD et utilise 'Autre numéro' quand précisé", async () => {
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ date_achat_carte: null, date_expiration_carte: null, phone: '+243800000001' }));
      ((Configs as any).findOne as jest.Mock).mockResolvedValue(row({ taux_change: 2800, prix_carte_cooperative: 5600 }));
      (Payements.pay as jest.Mock).mockResolvedValue({ code: 200, data: {} });

      const res = mockRes();
      await __controllerCarteCooperative.commander(fakeReq({ body: { devise: 'USD', mode_numero: 'autre', numero_autre: '+243900000002' } }), res);

      expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ phone: '+243900000002', currency: 'USD', amount: 2 }));
    });

    it("403 si l'appelant n'a aucune coopérative associée", async () => {
      const res = mockRes();
      await __controllerCarteCooperative.commander(fakeReq({ currentuser: { __id: 1, roles: [3], id_cooperative: undefined } }), res);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it("404 si la coopérative est introuvable", async () => {
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(null);
      const res = mockRes();
      await __controllerCarteCooperative.commander(fakeReq(), res);
      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("statut - expose le QR (num_enregistrement) et le prix dédié", () => {
    it("retourne carte_qr=num_enregistrement et le prix carte coopérative (pas celui de la carte membre)", async () => {
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({
        num_enregistrement: '123456789012', date_achat_carte: null, date_expiration_carte: null, statut_paiement_carte: 'non_commandee',
      }));
      ((Configs as any).findOne as jest.Mock).mockResolvedValue(row({ taux_change: 2800, prix_carte_cooperative: 15000, prix_carte_membre: 5000 }));

      const res = mockRes();
      await __controllerCarteCooperative.statut({ currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request, res);

      const payload = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(payload.carte_qr).toBe('123456789012');
      expect(payload.prix.CDF.montant).toBe(15000);
    });
  });

  describe("verifierPaiement - confirmation FlexPay -> validité 1 an à partir de la date d'achat", () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it("fixe date_achat_carte=maintenant et date_expiration_carte=+1an quand FlexPay confirme (asstatut='0')", async () => {
      const coop = row({ reference_paiement_carte: 'REF123', statut_paiement_carte: 'en_attente' });
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(coop);
      (Payements.checkBrut as jest.Mock).mockResolvedValue({ code: 200, data: { asstatut: '0' } });

      const res = mockRes();
      await __controllerCarteCooperative.verifierPaiement(fakeReq(), res);

      expect(coop.update).toHaveBeenCalledTimes(1);
      const payload = (coop.update as jest.Mock).mock.calls[0][0];
      expect(payload.statut_paiement_carte).toBe('payee');
      const diffMs = payload.date_expiration_carte.getTime() - payload.date_achat_carte.getTime();
      expect(diffMs).toBe(365 * 24 * 60 * 60 * 1000);
    });

    it("reste en_attente si FlexPay ne confirme pas encore", async () => {
      const coop = row({ reference_paiement_carte: 'REF123', statut_paiement_carte: 'en_attente' });
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(coop);
      (Payements.checkBrut as jest.Mock).mockResolvedValue({ code: 200, data: { asstatut: '1' } });

      const res = mockRes();
      await __controllerCarteCooperative.verifierPaiement(fakeReq(), res);

      expect(coop.update).not.toHaveBeenCalled();
    });
  });
});
