import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M {}
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), findOrCreate: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { calcProductPrice: jest.fn().mockResolvedValue(1200) } }));

import { __controllerStocks } from '../controller.stocks';
import { Stocks } from '../../__models/model.stocks';
import { Produits } from '../../__models/model.produits';
import { Hasproducts } from '../../__models/model.hasproducts';
import { Configs } from '../../__models/model.configs';
import { Unites } from '../../__models/model.unitemesures';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Cooperatives } from '../../__models/model.cooperatives';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>, extra: Record<string, any> = {}) {
  return { toJSON: () => data, ...extra };
}

describe('controller.stocks.in - historique créé à CHAQUE livraison (régression), avec le prix réel', () => {
  const item = {
    id_produit: 7, qte: 100, prix_unitaire: 500, currency: 'CDF',
    date_production: '2025-09-10', id_member: '42',
  };

  beforeEach(() => {
    ((Stocks as any).create as jest.Mock).mockReset().mockResolvedValue(row({ id: 99 }));
    ((Configs as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_change: 2800, commission_price: 0.1 }));
    ((Produits as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ produit: 'Maïs', id_unity: 1, id_category: 2, tva: 16 }));
    ((Unites as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ unity: 'kg' }));
    ((Historiquesmembersstocks as any).create as jest.Mock).mockReset().mockResolvedValue({});
    ((Cooperatives as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_commission_vente: 10 }));
  });

  function fakeReq() {
    return {
      body: { id_cooperative: 5, items: [item], description: 'test' },
      currentuser: { __id: 1, roles: [1] }, // super_admin: enforceCooperativeId le laisse passer tel quel
    } as unknown as Request;
  }

  it('crée une ligne d\'historique (avec prix réel) même quand Hasproducts existait déjà', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false, // Hasproducts existait déjà : AVANT ce correctif, aucun historique n'était créé ici
    ]);

    await __controllerStocks.in(fakeReq(), mockRes());

    expect(Historiquesmembersstocks.create).toHaveBeenCalledTimes(1);
    const payload = (Historiquesmembersstocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.prix_unitaire).toBe(500);
    expect(payload.currency).toBe('CDF');
    expect(payload.montant_cdf).toBe(100 * 500); // CDF : pas de conversion
    expect(payload.TblEcomUserId).toBe(42);
  });

  it('crée aussi une ligne d\'historique quand Hasproducts vient d\'être créé (comportement déjà existant, inchangé)', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([row({ qte: 100 }), true]);

    await __controllerStocks.in(fakeReq(), mockRes());

    expect(Historiquesmembersstocks.create).toHaveBeenCalledTimes(1);
  });

  it('convertit en CDF quand la livraison est en USD', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);
    const reqUsd = fakeReq();
    (reqUsd.body as any).items = [{ ...item, currency: 'USD' }];

    await __controllerStocks.in(reqUsd, mockRes());

    const payload = (Historiquesmembersstocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.montant_cdf).toBe(100 * 500 * 2800);
  });

  it('initialise qte_restante = qte sur la ligne d\'historique (lot FIFO/FEFO consommable)', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);

    await __controllerStocks.in(fakeReq(), mockRes());

    const payload = (Historiquesmembersstocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.qte_restante).toBe(100);
  });

  it('persiste la saison (campagne/annee) choisie sur le lot de stock', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);
    const req = fakeReq();
    (req.body as any).campagne = 'B';
    (req.body as any).annee = 2026;

    await __controllerStocks.in(req, mockRes());

    const payload = (Stocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.campagne).toBe('B');
    expect(payload.annee).toBe(2026);
  });

  it('accepte un approvisionnement sans saison (campagne/annee restent null)', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);

    await __controllerStocks.in(fakeReq(), mockRes());

    const payload = (Stocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.campagne).toBeUndefined();
    expect(payload.annee).toBeUndefined();
  });

  it('snapshote les déductions (commission KivuGreen + commission coopérative) sur la ligne d\'historique', async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);

    await __controllerStocks.in(fakeReq(), mockRes());

    // qte:100 * prix_unitaire:500 = 50000 brut ; commission_price:0.1 (Configs) ;
    // taux_commission_vente:10 (Cooperatives, voir beforeEach).
    const payload = (Historiquesmembersstocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.montant_commission_kivugreen).toBe(5000);
    expect(payload.montant_commission_cooperative).toBe(5000);
    expect(payload.montant_net_producteur).toBe(40000);
  });

  it("renvoie le détail des déductions par produit dans la réponse (pour le reçu)", async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);
    const res = mockRes();

    await __controllerStocks.in(fakeReq(), res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.produits[0].deductions).toEqual(expect.objectContaining({
      montant_brut: 50000,
      montant_commission_kivugreen: 5000,
      montant_commission_cooperative: 5000,
      montant_net: 40000,
    }));
  });

  it("applique une retenue éventuelle fournie par item", async () => {
    ((Hasproducts as any).findOrCreate as jest.Mock).mockResolvedValue([
      row({ qte: 10 }, { increment: jest.fn().mockResolvedValue(true) }),
      false,
    ]);
    const req = fakeReq();
    (req.body as any).items = [{ ...item, retenue: 500 }];

    await __controllerStocks.in(req, mockRes());

    const payload = (Historiquesmembersstocks.create as jest.Mock).mock.calls[0][0];
    expect(payload.montant_net_producteur).toBe(50000 - 5000 - 5000 - 500);
  });
});
