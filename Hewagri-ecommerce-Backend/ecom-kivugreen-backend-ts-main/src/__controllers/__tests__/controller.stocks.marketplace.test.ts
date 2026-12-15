import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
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
import { Hasproducts } from '../../__models/model.hasproducts';
import { Configs } from '../../__models/model.configs';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Historiquesmembersstocks } from '../../__models/model.histories';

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

describe('controller.stocks - mise en ligne marketplace', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('proposerPrixVente', () => {
    it('propose un prix depuis le coût de référence (cout_approvisionnement), pas le prix courant modifié', async () => {
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(row({ id: 1, cout_approvisionnement: 850, prix_unitaire: 999, qte: 100, TblEcomCooperativeId: 5 }));
      (Configs.findOne as jest.Mock).mockResolvedValue(row({ commission_price: 0.05 }));
      (Cooperatives.findOne as jest.Mock).mockResolvedValue(row({ taux_commission_vente: 10 }));
      const req = { params: { idhasproduct: '1' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.proposerPrixVente(req, res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.prix_propose).toBe(1000); // 850 / (1 - 0.05 - 0.10)
      expect(body.cout_approvisionnement).toBe(850);
    });

    it("403 si le produit n'appartient pas à la coopérative de l'appelant", async () => {
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(row({ id: 1, cout_approvisionnement: 850, qte: 100, TblEcomCooperativeId: 9 }));
      const req = { params: { idhasproduct: '1' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.proposerPrixVente(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });

  describe('mettreEnLigne', () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        body: { id_hasproduct: 1, prix_vente: 1000, qte_en_ligne: 50, currency: 'CDF' },
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it('publie une quantité <= stock disponible avec le prix choisi', async () => {
      const hasproduct = row({ qte: 100, cout_approvisionnement: 850, prix_unitaire: 850, est_en_ligne: false, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      (Configs.findOne as jest.Mock).mockResolvedValue(row({ commission_price: 0.05 }));
      (Cooperatives.findOne as jest.Mock).mockResolvedValue(row({ taux_commission_vente: 10 }));
      const res = mockRes();

      await __controllerStocks.mettreEnLigne(fakeReq(), res);

      expect(hasproduct.update).toHaveBeenCalledWith(expect.objectContaining({ est_en_ligne: true, qte_en_ligne: 50, prix_plus_commission: 1000 }));
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('406 : rejette une quantité à publier > stock disponible', async () => {
      const hasproduct = row({ qte: 30, cout_approvisionnement: 850, est_en_ligne: false, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      const res = mockRes();

      await __controllerStocks.mettreEnLigne(fakeReq({ body: { id_hasproduct: 1, prix_vente: 1000, qte_en_ligne: 50 } }), res);

      expect(res.status).toHaveBeenCalledWith(406);
      expect(hasproduct.update).not.toHaveBeenCalled();
    });

    it('409 : refuse de republier un produit déjà en ligne (utiliser modifierEnLigne)', async () => {
      const hasproduct = row({ qte: 100, cout_approvisionnement: 850, est_en_ligne: true, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      const res = mockRes();

      await __controllerStocks.mettreEnLigne(fakeReq(), res);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it("isolation : ne publie jamais un produit d'une AUTRE coopérative", async () => {
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(null); // findOne scoping TblEcomCooperativeId ne trouve rien
      const res = mockRes();

      await __controllerStocks.mettreEnLigne(fakeReq(), res);

      expect(Hasproducts.findOne).toHaveBeenCalledWith({ where: { id: 1, TblEcomCooperativeId: 5 } });
      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe('modifierEnLigne', () => {
    it('modifie le prix et la quantité publiée en temps réel', async () => {
      const hasproduct = row({ qte: 100, qte_en_ligne: 50, prix_plus_commission: 1000, est_en_ligne: true, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      const req = { body: { id_hasproduct: 1, prix_vente: 1100, qte_en_ligne: 70 }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.modifierEnLigne(req, res);

      expect(hasproduct.update).toHaveBeenCalledWith({ prix_plus_commission: 1100, qte_en_ligne: 70 });
    });

    it("409 : refuse de modifier un produit qui n'est pas en ligne", async () => {
      const hasproduct = row({ qte: 100, qte_en_ligne: 0, est_en_ligne: false, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      const req = { body: { id_hasproduct: 1, prix_vente: 1100 }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.modifierEnLigne(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe('retirerDeLigne', () => {
    it('dépublie (est_en_ligne=false, qte_en_ligne=0)', async () => {
      const hasproduct = row({ est_en_ligne: true, qte_en_ligne: 50, TblEcomCooperativeId: 5 });
      (Hasproducts.findOne as jest.Mock).mockResolvedValue(hasproduct);
      const req = { body: { id_hasproduct: 1 }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.retirerDeLigne(req, res);

      expect(hasproduct.update).toHaveBeenCalledWith({ est_en_ligne: false, qte_en_ligne: 0 });
    });
  });

  describe('parProduit - regroupement par produit (FIFO/FEFO)', () => {
    it('regroupe les lots par TblEcomProduitId et renvoie la méthode/lot prioritaire', async () => {
      Historiquesmembersstocks.belongsTo = jest.fn();
      (Hasproducts.findAll as jest.Mock).mockResolvedValue([row({ id: 99, TblEcomProduitId: 7, est_en_ligne: false, qte_en_ligne: 0 })]);
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
        row({
          id: 1, TblEcomProduitId: 7, qte_restante: 100, date_production: '2025-01-01',
          __tbl_ecom_produit: { produit: 'Maïs', methode_gestion_stock: 'FIFO' },
          __tbl_ecom_unitesmesure: { unity: 'kg', equival_kgs: 1 },
          __tbl_ecom_stock: { date_expiration: '2025-06-01', campagne: 'A', annee: 2025 },
        }),
        row({
          id: 2, TblEcomProduitId: 7, qte_restante: 50, date_production: '2025-02-01',
          __tbl_ecom_produit: { produit: 'Maïs', methode_gestion_stock: 'FIFO' },
          __tbl_ecom_unitesmesure: { unity: 'kg', equival_kgs: 1 },
          __tbl_ecom_stock: { date_expiration: '2025-07-01', campagne: 'B', annee: 2025 },
        }),
      ]);
      const req = { params: { idcooperative: '5' } } as unknown as Request;
      const res = mockRes();

      await __controllerStocks.parProduit(req, res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.count).toBe(1);
      expect(body.rows[0].produit).toBe('Maïs');
      expect(body.rows[0].qte_totale_disponible).toBe(150);
      expect(body.rows[0].methode).toBe('FIFO');
      expect(body.rows[0].lot_prioritaire.id).toBe(1); // le plus ancien
      expect(body.rows[0].lots.length).toBe(2);
      expect(body.rows[0].id_hasproduct).toBe(99);
    });

    it('reconstitue les lots sans qte_restante à partir du stock agrégé et liste les ruptures', async () => {
      Historiquesmembersstocks.belongsTo = jest.fn();
      (Hasproducts.findAll as jest.Mock).mockResolvedValue([
        row({ id: 10, TblEcomProduitId: 7, qte: 30, qte_critique: 40, cout_approvisionnement: 100 }),
        row({ id: 11, TblEcomProduitId: 8, qte: 0, __tbl_ecom_produit: { produit: 'Haricot' }, __tbl_ecom_unitesmesure: { unity: 'kg', equival_kgs: 1 } }),
      ]);
      const lot = (id: number, date: string) => row({
        id, TblEcomProduitId: 7, qte: 20, qte_restante: null, date_production: date,
        __tbl_ecom_produit: { produit: 'Maïs', methode_gestion_stock: 'FIFO' }, __tbl_ecom_unitesmesure: { unity: 'kg', equival_kgs: 1 },
      });
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([lot(1, '01-01-2026'), lot(2, '01-03-2026')]);
      const res = mockRes();

      await __controllerStocks.parProduit({ params: { idcooperative: '5' } } as unknown as Request, res);

      const rows = (res.json as jest.Mock).mock.calls[0][0].data.rows;
      const mais = rows.find((r: any) => r.id_produit === 7);
      expect(mais).toMatchObject({ qte_totale_disponible: 30, lots_reconstitues: true, statut: 'critique', valeur_stock: 3000, ecart_stock_agrege: 0 });
      expect(mais.lots.map((l: any) => [l.id, l.qte])).toEqual([[1, 10], [2, 20]]);
      expect(rows.find((r: any) => r.id_produit === 8)).toMatchObject({ produit: 'Haricot', statut: 'rupture', lots: [] });
    });
  });
});
