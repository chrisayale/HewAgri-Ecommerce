import { Request, Response } from 'express';

/**
 * Régression multi-appartenance : historiqueapprovisonnementmember ne
 * filtrait QUE par TblEcomUserId, exposant l'historique d'approvisionnement
 * d'un membre dans TOUTES ses coopératives (pas seulement celle de
 * l'appelant) une fois qu'un membre peut appartenir à plusieurs
 * coopératives (voir helper.multiappartenance.ts).
 */
jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findAndCountAll: jest.fn().mockResolvedValue({ rows: [], count: 0 }), ...methods });
  return M;
}

jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasroles', () => ({ Hasroles: mockModel() }));
jest.mock('../../__models/model.roles', () => ({ Roles: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.banks', () => ({ Banks: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.typelivraison', () => ({ Typelivraisons: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__models/model.categories', () => ({ Categories: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));

import { __controlerStatistics } from '../controller.statistics';
import { Historiquesmembersstocks } from '../../__models/model.histories';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe('controller.statistics.historiqueapprovisonnementmember - isolation multi-appartenance', () => {
  beforeEach(() => jest.clearAllMocks());

  it("scoping à la coopérative ACTIVE de l'appelant (manager, rôle 3) - jamais les autres coopératives du membre", async () => {
    ((Historiquesmembersstocks as any).findAndCountAll as jest.Mock).mockResolvedValue({ rows: [], count: 0 });
    const req = {
      params: { id_member: '42' },
      currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
    } as unknown as Request;

    await __controlerStatistics.historiqueapprovisonnementmember(req, mockRes());

    const where = (Historiquesmembersstocks.findAndCountAll as jest.Mock).mock.calls[0][0].where;
    expect(where.TblEcomUserId).toBe('42');
    expect(where.TblEcomCooperativeId).toBe(5);
  });

  it('super_admin (rôle 1) voit TOUTES les coopératives de ce membre (pas de filtre coopérative)', async () => {
    ((Historiquesmembersstocks as any).findAndCountAll as jest.Mock).mockResolvedValue({ rows: [], count: 0 });
    const req = {
      params: { id_member: '42' },
      currentuser: { __id: 1, roles: [1] },
    } as unknown as Request;

    await __controlerStatistics.historiqueapprovisonnementmember(req, mockRes());

    const where = (Historiquesmembersstocks.findAndCountAll as jest.Mock).mock.calls[0][0].where;
    expect(where.TblEcomCooperativeId).toBeUndefined();
  });
});
