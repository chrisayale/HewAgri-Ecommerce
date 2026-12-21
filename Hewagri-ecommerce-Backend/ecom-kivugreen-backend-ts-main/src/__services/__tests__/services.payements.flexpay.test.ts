/**
 * Contrat avec l'API FlexPay v2.0 (documentation corporate, 23/05/2026) :
 * POST paymentService {merchant, type, phone, reference, amount, currency, callback_url}
 * puis GET check/{orderNumber}.
 */
jest.mock('axios', () => {
  const fn: any = jest.fn();
  fn.interceptors = { request: { use: jest.fn() }, response: { use: jest.fn() } };
  return { __esModule: true, default: fn };
});
jest.mock('../../__models/model.payements', () => {
  class Paiements { static create = jest.fn(); static findOne = jest.fn(); d: any; constructor(d: any = {}) { this.d = d } toJSON() { return this.d } }
  return { Paiements };
});
jest.mock('../../__models/model.commandes', () => ({ Commandes: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../serives.all', () => ({
  Services: {
    calcAmountBeforePaiement: ({ amount }: any) => amount,
    reCalcAmountBeforePaiement: ({ amount }: any) => amount,
    loggerSystem: jest.fn(),
    onSendSMS: jest.fn().mockResolvedValue({ code: 200 }),
  },
}));

process.env.APP_FLEXPAYMERCHANTID = 'MARCHAND';
process.env.APP_FLEXPAYURL = 'http://flexpay.test/api/rest/v1/paymentService';
process.env.APP_FLEXPAYURLCHECK = 'http://flexpay.test/api/rest/v1/check';
process.env.APP_CALLBACKURL = 'https://api.exemple.cd/api/payements/payement/webhook';
process.env.APP_FLEXPAYTOKEN = 'jeton';

import axios from 'axios';
import { Payements } from '../services.payements';
import { Paiements } from '../../__models/model.payements';

const ax = axios as unknown as jest.Mock;
beforeEach(() => jest.clearAllMocks());

describe('Payements.pay - requête conforme à FlexPay', () => {
  it('envoie callback_url et callbackUrl, type 1, téléphone sans +, en-têtes JSON', async () => {
    ax.mockResolvedValue({ status: 200, data: { code: '0', message: 'ok', orderNumber: 'ORD123' } });
    const cree = new (Paiements as any)({});
    (Paiements.create as jest.Mock).mockResolvedValue(cree);
    await Payements.pay({ phone: '0825391607', customer_phone: '0825391607', amount: 100, currency: 'cdf', createdby: 1, reference: 'REF1' }).catch(() => { });
    const req = ax.mock.calls[0][0];
    expect(req.url).toBe(process.env.APP_FLEXPAYURL);
    expect(req.headers.Authorization).toBe('Bearer jeton');
    expect(req.data).toMatchObject({ merchant: 'MARCHAND', type: '1', reference: 'REF1', amount: 100, currency: 'CDF', callback_url: process.env.APP_CALLBACKURL });
    expect(req.data.callbackUrl).toBe(process.env.APP_CALLBACKURL);
    expect(req.headers.Accept).toBe('application/json');
    expect(req.data.phone).toMatch(/^243\d{9}$/);
    // orderNumber FlexPay conservé pour la vérification.
    expect((Paiements.create as jest.Mock).mock.calls[0][0]).toMatchObject({ realref: 'REF1', reference: 'ORD123' });
  });
});

describe('Payements.checkBrut - GET check/{orderNumber}', () => {
  const paiement = () => new (Paiements as any)({ realref: 'REF1', reference: 'ORD123', amount: 100, currency: 'CDF', phone: '243825391607' });

  it("interroge FlexPay avec l'orderNumber, pas notre référence", async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement());
    ax.mockResolvedValue({ status: 200, data: { code: '0', transaction: { status: '0' } } });
    const r = await Payements.checkBrut({ idtransaction: 'REF1' });
    expect(ax.mock.calls[0][0].url).toBe('http://flexpay.test/api/rest/v1/check/ORD123');
    expect(r.data.asstatut).toBe('0');
  });

  it('« Aucune transaction trouvée » (transaction null) = en attente, sans plantage', async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(paiement());
    ax.mockResolvedValue({ status: 200, data: { code: '1', message: 'Aucune transaction trouvée', transaction: null } });
    const r = await Payements.checkBrut({ idtransaction: 'REF1' });
    expect(r.code).toBe(200);
    expect(r.data.asstatut).toBe('2');
  });
});

it('ne double pas « Bearer » si le jeton du .env le contient déjà', () => {
  const { enTetesFlexPay } = require('../services.payements');
  expect(enTetesFlexPay().Authorization).toBe('Bearer jeton');
});
