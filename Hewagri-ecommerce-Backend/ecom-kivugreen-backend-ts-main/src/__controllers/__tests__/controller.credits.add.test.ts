import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

jest.mock('../../__models', () => ({ Users: { findOne: jest.fn() } }));
jest.mock('../../__models/model.credits', () => {
  class Credits { static belongsTo = jest.fn(); }
  (Credits as any).create = jest.fn();
  return { Credits };
});
jest.mock('../../__models/model.banks', () => ({ Banks: { findOne: jest.fn(), findAll: jest.fn() } }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findOne: jest.fn() } }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: {} }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue(undefined) } }));

import { __controllersCredits } from '../controller.credits';
import { Credits } from '../../__models/model.credits';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Users } from '../../__models';
import { Banks } from '../../__models/model.banks';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>) {
  return { toJSON: () => data };
}

describe('controller.credits.add - demande de crédit agricole (coopérative/membre)', () => {
  beforeEach(() => jest.clearAllMocks());

  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      body: { montant: 1000, currency: 'USD', motif: 'achat intrants', periode_remboursement: 6 },
      currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
      ...overrides,
    } as unknown as Request;
  }

  it('crée une demande COOPÉRATIVE (pas de id_member) avec id_cooperative forcé depuis le token', async () => {
    (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
    const res = mockRes();

    await __controllersCredits.add(fakeReq(), res);

    expect(Credits.create).toHaveBeenCalledTimes(1);
    const payload = (Credits.create as jest.Mock).mock.calls[0][0];
    expect(payload.id_cooperative).toBe(5);
    expect(payload.type_credit).toBe('cooperative');
    expect(payload.id_user).toBeUndefined();
    expect(payload.annee).toBe(new Date().getFullYear());
  });

  it("crée une demande MEMBRE si ce membre appartient à la coopérative active de l'appelant", async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(row({ id: 1 }));
    (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
    const res = mockRes();

    await __controllersCredits.add(fakeReq({ body: { id_member: 42, montant: 500, currency: 'CDF', motif: 'semences', periode_remboursement: 3, campagne: 'A', annee: 2026 } }), res);

    expect(Hasmembers.findOne).toHaveBeenCalledWith({ where: { TblEcomUserId: 42, TblEcomCooperativeId: 5 } });
    const payload = (Credits.create as jest.Mock).mock.calls[0][0];
    expect(payload.type_credit).toBe('member');
    expect(payload.id_user).toBe(42);
    expect(payload.campagne).toBe('A');
    expect(payload.annee).toBe(2026);
  });

  it("403 : rejette une demande MEMBRE si le membre n'appartient PAS à la coopérative active (isolation)", async () => {
    (Hasmembers.findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();

    await __controllersCredits.add(fakeReq({ body: { id_member: 999, montant: 500, currency: 'CDF', motif: 'semences', periode_remboursement: 3 } }), res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(Credits.create).not.toHaveBeenCalled();
  });

  it("403 : rejette l'appelant sans coopérative associée (et non super_admin)", async () => {
    const res = mockRes();
    await __controllersCredits.add(fakeReq({ currentuser: { __id: 1, roles: [3], id_cooperative: undefined } }), res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(Credits.create).not.toHaveBeenCalled();
  });

  it("isolation stricte : un manager ne peut PAS injecter un id_cooperative dans le body pour viser une AUTRE coopérative", async () => {
    (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
    const res = mockRes();

    await __controllersCredits.add(fakeReq({ body: { id_cooperative: 999, montant: 1000, currency: 'USD', motif: 'x', periode_remboursement: 6 } }), res);

    const payload = (Credits.create as jest.Mock).mock.calls[0][0];
    expect(payload.id_cooperative).toBe(5); // jamais 999
  });

  it('super_admin peut préciser explicitement id_cooperative', async () => {
    (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
    const res = mockRes();

    await __controllersCredits.add(fakeReq({ currentuser: { __id: 1, roles: [1] }, body: { id_cooperative: 7, montant: 1000, currency: 'USD', motif: 'x', periode_remboursement: 6 } }), res);

    const payload = (Credits.create as jest.Mock).mock.calls[0][0];
    expect(payload.id_cooperative).toBe(7);
  });

  it('rejette un montant <= 0', async () => {
    const res = mockRes();
    await __controllersCredits.add(fakeReq({ body: { montant: 0, currency: 'USD', motif: 'x', periode_remboursement: 6 } }), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Credits.create).not.toHaveBeenCalled();
  });

  describe('ciblage bancaire (banques_cibles) - voir helper.creditrequest.ts', () => {
    it("par défaut (champ absent) : banques_cibles=null, TOUTES les banques reçoivent l'alerte", async () => {
      (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
      const res = mockRes();

      await __controllersCredits.add(fakeReq(), res);

      expect(Banks.findAll).not.toHaveBeenCalled();
      const payload = (Credits.create as jest.Mock).mock.calls[0][0];
      expect(payload.banques_cibles).toBeNull();
    });

    it('sélection explicite de banques actives : stockée telle quelle après vérification', async () => {
      (Banks.findAll as jest.Mock).mockResolvedValue([row({ id: 3 }), row({ id: 7 })]);
      (Credits.create as jest.Mock).mockResolvedValue(Object.assign(new (Credits as any)(), { toJSON: () => ({}) }));
      const res = mockRes();

      await __controllersCredits.add(fakeReq({ body: { montant: 1000, currency: 'USD', motif: 'x', periode_remboursement: 6, banques_cibles: [3, 7] } }), res);

      expect(Banks.findAll).toHaveBeenCalledWith(expect.objectContaining({ where: { id: [3, 7], statut: 'active' } }));
      const payload = (Credits.create as jest.Mock).mock.calls[0][0];
      expect(payload.banques_cibles).toEqual([3, 7]);
    });

    it('406 si une banque sélectionnée est introuvable/inactive', async () => {
      (Banks.findAll as jest.Mock).mockResolvedValue([row({ id: 3 })]); // 7 manquante
      const res = mockRes();

      await __controllersCredits.add(fakeReq({ body: { montant: 1000, currency: 'USD', motif: 'x', periode_remboursement: 6, banques_cibles: [3, 7] } }), res);

      expect(res.status).toHaveBeenCalledWith(406);
      expect(Credits.create).not.toHaveBeenCalled();
    });

    it("406 si banques_cibles n'est pas un tableau", async () => {
      const res = mockRes();
      await __controllersCredits.add(fakeReq({ body: { montant: 1000, currency: 'USD', motif: 'x', periode_remboursement: 6, banques_cibles: 'toutes' } }), res);
      expect(res.status).toHaveBeenCalledWith(406);
      expect(Credits.create).not.toHaveBeenCalled();
    });
  });
});
