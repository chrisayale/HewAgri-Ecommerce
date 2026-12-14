jest.mock('axios', () => {
  const mockAxios: any = jest.fn();
  mockAxios.interceptors = { request: { use: jest.fn() }, response: { use: jest.fn() } };
  return mockAxios;
});

class MockPaiements { static findOne = jest.fn(); toJSON() { return (this as any)._data; } }
jest.mock('../../__models/model.payements', () => ({ Paiements: MockPaiements }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: { findAll: jest.fn() } }));

import axios from 'axios';
import { Paiements } from '../../__models/model.payements';
import { Payements } from '../services.payements';

function row(data: Record<string, any>) {
  const instance = new (Paiements as any)();
  instance._data = data;
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('Payements.checkBrut - alignement FlexPay (traite un 404 comme "en attente")', () => {
  it("renvoie asstatut='2' (en attente) quand FlexPay répond 404, au lieu d'une erreur 500", async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(
      row({ phone: '+243800000000', currency: 'CDF', customer_phone: '+243800000000', realref: 'T1', amount: 1000 })
    );
    (axios as unknown as jest.Mock).mockResolvedValue({ status: 404, data: {} });

    const result = await Payements.checkBrut({ idtransaction: 'T1' });

    expect(result.code).toBe(200);
    expect(result.data.asstatut).toBe('2');
  });

  it('renvoie le statut réel quand FlexPay répond 200', async () => {
    (Paiements.findOne as jest.Mock).mockResolvedValue(
      row({ phone: '+243800000000', currency: 'CDF', customer_phone: '+243800000000', realref: 'T1', amount: 1000 })
    );
    (axios as unknown as jest.Mock).mockResolvedValue({ status: 200, data: { transaction: { status: '0' } } });

    const result = await Payements.checkBrut({ idtransaction: 'T1' });

    expect(result.code).toBe(200);
    expect(result.data.asstatut).toBe('0');
  });
});
