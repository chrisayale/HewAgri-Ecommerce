import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.payements', () => ({ Paiements: mockModel({ update: jest.fn() }) }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__services/services.payements', () => ({ Payements: { pay: jest.fn(), checkBrut: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }), notifierTransporteursCommande: jest.fn().mockResolvedValue(0) } }));

import { __controllerPayements } from '../controller.payements';
import { Paiements } from '../../__models/model.payements';
import { Commandes } from '../../__models/model.commandes';
import { Services } from '../../__services/serives.all';
import { Payements } from '../../__services/services.payements';

const flexpay = (asstatut: any, code = 200) => ({ code, message: 'ok', data: { asstatut } });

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

beforeEach(() => { jest.clearAllMocks(); jest.useFakeTimers(); (Paiements.update as jest.Mock).mockResolvedValue([1]); (Payements.checkBrut as jest.Mock).mockReset().mockResolvedValue(flexpay('0')); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

describe('controller.payements.webhookFlexPay - idempotent', () => {
  it('toujours 200 quand orderNumber/reference sont absents (jamais de retries FlexPay en boucle)', async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(null);
    const req = { body: { code: '0' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(Commandes.findAll).not.toHaveBeenCalled();
  });

  it('toujours 200 quand orderNumber est inconnu en base (jamais de retries FlexPay en boucle)', async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(null);
    const req = { body: { orderNumber: 'inconnu', code: '0' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(Commandes.findAll).not.toHaveBeenCalled();
  });

  it("confirme le paiement : recherche par orderNumber (pas par 'reference'), commandes passées à payée (state=3), Paiements.status=1 (payé), référence opérateur capturée, SMS envoyé", async () => {
    const paiement = row(Paiements, { status: 0, realref: 'T1', phone: '+243800000000', customer_phone: '+243800000000', amount: 1000, currency: 'CDF' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);
    const cmd = row(Commandes, { id: 1 });
    (Commandes.findAll as jest.Mock).mockResolvedValue([cmd]);

    // Callback FlexPay réel : reference = notre référence marchande (realref),
    // orderNumber = la clé stockée dans Paiements.reference, code = résultat.
    const req = { body: { reference: 'T1', orderNumber: 'ORD-1', code: '0', provider_reference: 'MPESA-XYZ' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);

    expect(Paiements.findOne).toHaveBeenCalledWith({ where: { reference: 'ORD-1' } });
    expect(cmd.update).toHaveBeenCalledWith({ state: 3 });
    expect(Paiements.update).toHaveBeenCalledWith({ status: 1, provider_reference: 'MPESA-XYZ' }, expect.objectContaining({ where: expect.objectContaining({ realref: 'T1' }) }));
    expect(Services.onSendSMS).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("IDEMPOTENT : un paiement déjà confirmé (status=1) n'est jamais retraité (rejeu du callback)", async () => {
    const paiement = row(Paiements, { status: 1, realref: 'T1', phone: '+243800000000', amount: 1000, currency: 'CDF' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);

    const req = { body: { orderNumber: 'ORD-1', code: '0' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);

    expect(Commandes.findAll).not.toHaveBeenCalled();
    expect(Paiements.update).not.toHaveBeenCalled();
    expect(Services.onSendSMS).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("ne traite rien si le code FlexPay ne vaut pas succès ('0')", async () => {
    const paiement = row(Paiements, { status: 0, realref: 'T1' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);

    const req = { body: { orderNumber: 'ORD-1', code: '1', message: 'echec' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);

    expect(Paiements.update).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.payements.webhookFlexPay - faux signalements', () => {
  const preparer = (ref: string) => {
    const paiement = row(Paiements, { status: 0, realref: ref, phone: '+243800000000', amount: 1000, currency: 'CDF' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);
    const cmd = row(Commandes, { id: 1 });
    (Commandes.findAll as jest.Mock).mockResolvedValue([cmd]);
    const appeler = async () => {
      const res = mockRes();
      await __controllerPayements.webhookFlexPay({ body: { reference: ref, orderNumber: 'ORD-' + ref, code: '0' } } as unknown as Request, res);
      return res;
    };
    return { paiement, cmd, appeler };
  };

  it.each([['en attente', flexpay('2')], ['FlexPay en erreur', flexpay(undefined, 500)]])(
    "code '0' reçu mais paiement %s chez FlexPay : la commande reste impayée", async (nom, reponse) => {
      (Payements.checkBrut as jest.Mock).mockResolvedValue(reponse);
      const { cmd, appeler } = preparer('F-' + nom);
      const res = await appeler();
      await jest.advanceTimersByTimeAsync(200_000);
      expect(cmd.update).not.toHaveBeenCalled();
      expect(Paiements.update).not.toHaveBeenCalled();
      expect(Services.onSendSMS).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(Payements.checkBrut).toHaveBeenCalledTimes(4);
    });

  it('vrai paiement que FlexPay montre en retard : validé au nouvel essai, une seule fois', async () => {
    (Payements.checkBrut as jest.Mock).mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(flexpay('2'));
    const { cmd, appeler } = preparer('RETARD');
    await appeler();
    expect(cmd.update).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(200_000);
    expect(cmd.update).toHaveBeenCalledTimes(1);
    expect(cmd.update).toHaveBeenCalledWith({ state: 3 });
    expect(Services.onSendSMS).toHaveBeenCalledTimes(1);
  });

  it("refusé par FlexPay : noté échoué, commande impayée, aucun nouvel essai", async () => {
    (Payements.checkBrut as jest.Mock).mockResolvedValue(flexpay('1'));
    const { cmd, appeler } = preparer('REFUS');
    await appeler();
    await jest.advanceTimersByTimeAsync(200_000);
    expect(cmd.update).not.toHaveBeenCalled();
    expect(Paiements.update).toHaveBeenCalledWith({ status: 2 }, { where: { realref: 'REFUS', status: 0 } });
    expect(Payements.checkBrut).toHaveBeenCalledTimes(1);
  });

  it("noté échoué trop tôt puis payé : la commande est bien validée", async () => {
    const { paiement, cmd, appeler } = preparer('REPRISE');
    paiement.toJSON().status = 2;
    await appeler();
    expect(cmd.update).toHaveBeenCalledWith({ state: 3 });
  });

  it('webhook et vérification différée en même temps : le perdant n’envoie pas de second SMS', async () => {
    (Paiements.update as jest.Mock).mockResolvedValue([0]);
    await preparer('CROISE').appeler();
    expect(Services.onSendSMS).not.toHaveBeenCalled();
  });

  it('commande déjà livrée : jamais ramenée à « payée »', async () => {
    const { cmd, appeler } = preparer('LIVREE');
    cmd.toJSON().state = 4;
    await appeler();
    expect(cmd.update).not.toHaveBeenCalled();
  });

  it('rafale de faux appels : FlexPay interrogé une fois, pas à chaque appel', async () => {
    (Payements.checkBrut as jest.Mock).mockResolvedValue(flexpay('2'));
    const { appeler } = preparer('RAFALE');
    await Promise.all(Array.from({ length: 20 }, appeler));
    expect(Payements.checkBrut).toHaveBeenCalledTimes(1);
  });
});
