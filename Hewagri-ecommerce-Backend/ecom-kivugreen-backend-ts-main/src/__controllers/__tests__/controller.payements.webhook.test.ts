import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.payements', () => ({ Paiements: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__services/services.payements', () => ({ Payements: { pay: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }) } }));

import { __controllerPayements } from '../controller.payements';
import { Paiements } from '../../__models/model.payements';
import { Commandes } from '../../__models/model.commandes';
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

  it("confirme le paiement : recherche par orderNumber (pas par 'reference'), commandes passées à payée (state=3), Paiements.status=2, référence opérateur capturée, SMS envoyé", async () => {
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
    expect(paiement.update).toHaveBeenCalledWith({ status: 2, provider_reference: 'MPESA-XYZ' });
    expect(Services.onSendSMS).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("IDEMPOTENT : un paiement déjà confirmé (status=2) n'est jamais retraité (rejeu du callback)", async () => {
    const paiement = row(Paiements, { status: 2, realref: 'T1', phone: '+243800000000', amount: 1000, currency: 'CDF' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);

    const req = { body: { orderNumber: 'ORD-1', code: '0' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);

    expect(Commandes.findAll).not.toHaveBeenCalled();
    expect(paiement.update).not.toHaveBeenCalled();
    expect(Services.onSendSMS).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("ne traite rien si le code FlexPay ne vaut pas succès ('0')", async () => {
    const paiement = row(Paiements, { status: 0, realref: 'T1' });
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement);

    const req = { body: { orderNumber: 'ORD-1', code: '1', message: 'echec' } } as unknown as Request;
    const res = mockRes();
    await __controllerPayements.webhookFlexPay(req, res);

    expect(paiement.update).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
