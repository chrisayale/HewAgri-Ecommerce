import { Request, Response } from 'express';

jest.mock('../../__models/model.configs', () => ({ Configs: { upsert: jest.fn(), findOne: jest.fn() } }));

import { __controllerConfigs } from '../controller.configs';
import { Configs } from '../../__models/model.configs';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe('controller.configs.add - prix_carte_cooperative (distinct de prix_carte_membre)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('transmet prix_carte_cooperative à Configs.upsert quand fourni, sans toucher prix_carte_membre', async () => {
    (Configs.upsert as jest.Mock).mockResolvedValue([{ id: 1 }]);

    const req = { body: { taux_change: 2800, commission_price: 2.5, prix_carte_cooperative: 15000 } } as unknown as Request;
    const res = mockRes();
    await __controllerConfigs.add(req, res);

    const payload = (Configs.upsert as jest.Mock).mock.calls[0][0];
    expect(payload.prix_carte_cooperative).toBe(15000);
    expect(payload.prix_carte_membre).toBeUndefined();
  });

  it('garde prix_carte_cooperative inchangé (omis de upsert) quand non fourni', async () => {
    (Configs.upsert as jest.Mock).mockResolvedValue([{ id: 1 }]);

    const req = { body: { taux_change: 2800, commission_price: 2.5 } } as unknown as Request;
    const res = mockRes();
    await __controllerConfigs.add(req, res);

    const payload = (Configs.upsert as jest.Mock).mock.calls[0][0];
    expect(payload).not.toHaveProperty('prix_carte_cooperative');
  });
});
