function mockModel(methods: Record<string, any> = {}) {
  class M {
    static belongsTo = jest.fn();
  }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), decrement: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: mockModel() }));
jest.mock('../../__models/model.commandeslots', () => ({ CommandesLots: { bulkCreate: jest.fn() } }));

import { consommerStockLots } from '../helper.stockexit';
import { Produits } from '../../__models/model.produits';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { CommandesLots } from '../../__models/model.commandeslots';

function row(data: Record<string, any>) {
  return { toJSON: () => data };
}

function lot(id: number, qte_restante: number, date_production: string | null, date_expiration: string | null) {
  return row({ id, qte_restante, date_production, __tbl_ecom_stock: { date_expiration } });
}

describe('consommerStockLots', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('consomme en FIFO (entrée la plus ancienne) quand le produit est en FIFO', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
      lot(1, 50, '2025-06-01', null),
      lot(2, 50, '2025-01-01', null), // plus ancien -> consommé en premier malgré l'ordre de retour
    ]);

    const { methode, allocations, reste } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 30, transaction: {} });

    expect(methode).toBe('FIFO');
    expect(allocations).toEqual([{ lot: expect.objectContaining({ id: 2 }), qte_allouee: 30 }]);
    expect(reste).toBe(0);
    expect(Historiquesmembersstocks.decrement).toHaveBeenCalledWith('qte_restante', { by: 30, where: { id: 2 }, transaction: {} });
  });

  it('consomme en FEFO (expiration la plus proche) quand le produit est en FEFO', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FEFO' }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
      lot(1, 50, '2025-01-01', '2026-12-31'),
      lot(2, 50, '2025-06-01', '2026-01-15'), // expire plus tôt -> consommé en premier malgré une entrée plus récente
    ]);

    const { allocations } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 30, transaction: {} });

    expect(allocations).toEqual([{ lot: expect.objectContaining({ id: 2 }), qte_allouee: 30 }]);
  });

  it('traite un lot sans date d\'expiration comme non urgent en FEFO (consommé après les lots datés)', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FEFO' }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
      lot(1, 20, '2025-01-01', null), // pas de péremption connue
      lot(2, 20, '2025-01-01', '2026-03-01'),
    ]);

    const { allocations } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 30, transaction: {} });

    expect(allocations[0]).toEqual(expect.objectContaining({ lot: expect.objectContaining({ id: 2 }), qte_allouee: 20 }));
    expect(allocations[1]).toEqual(expect.objectContaining({ lot: expect.objectContaining({ id: 1 }), qte_allouee: 10 }));
  });

  it('retombe sur FIFO par défaut si methode_gestion_stock est absent/invalide', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: undefined }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([lot(1, 50, '2025-01-01', null)]);

    const { methode } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 10, transaction: {} });

    expect(methode).toBe('FIFO');
  });

  it('renvoie le reste non couvert quand la demande dépasse le stock disponible', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([lot(1, 10, '2025-01-01', null)]);

    const { reste } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 25, transaction: {} });

    expect(reste).toBe(15);
  });

  it('interroge Historiquesmembersstocks avec qte_restante > 0 uniquement, pour le bon produit/coopérative', async () => {
    (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
    (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([]);

    await consommerStockLots({ id_produit: 7, id_cooperative: 3, quantite: 10, transaction: {} });

    const call = (Historiquesmembersstocks.findAll as jest.Mock).mock.calls[0][0];
    expect(call.where.TblEcomProduitId).toBe(7);
    expect(call.where.TblEcomCooperativeId).toBe(3);
    expect(call.where.qte_restante).toBeDefined();
  });

  describe('traçabilité vente -> producteur', () => {
    it('enregistre chaque lot consommé avec son producteur, pour la commande', async () => {
      (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([
        row({ id: 1, qte_restante: 10, date_production: '2025-01-01', TblEcomUserId: 34, __tbl_ecom_stock: {} }),
        row({ id: 2, qte_restante: 50, date_production: '2025-02-01', TblEcomUserId: 35, __tbl_ecom_stock: {} }),
      ]);
      (CommandesLots.bulkCreate as jest.Mock).mockResolvedValue([]);

      await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 25, transaction: { t: 1 }, commande: { id: 99, transaction: 'VNT-1' } });

      expect(CommandesLots.bulkCreate).toHaveBeenCalledWith([
        { id_commande: 99, transaction: 'VNT-1', id_historique: 1, id_membre: 34, id_cooperative: 1, id_produit: 7, qte: 10 },
        { id_commande: 99, transaction: 'VNT-1', id_historique: 2, id_membre: 35, id_cooperative: 1, id_produit: 7, qte: 15 },
      ], { transaction: { t: 1 } });
    });

    it("n'écrit rien sans commande (appel historique)", async () => {
      (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([row({ id: 1, qte_restante: 10, date_production: '2025-01-01', TblEcomUserId: 34, __tbl_ecom_stock: {} })]);
      await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 5, transaction: {} });
      expect(CommandesLots.bulkCreate).not.toHaveBeenCalled();
    });

    it("ne bloque jamais la sortie de stock si l'écriture de traçabilité échoue", async () => {
      (Produits.findOne as jest.Mock).mockResolvedValue(row({ methode_gestion_stock: 'FIFO' }));
      (Historiquesmembersstocks.findAll as jest.Mock).mockResolvedValue([row({ id: 1, qte_restante: 10, date_production: '2025-01-01', TblEcomUserId: 34, __tbl_ecom_stock: {} })]);
      (CommandesLots.bulkCreate as jest.Mock).mockRejectedValue(new Error("Table doesn't exist"));
      const erreur = jest.spyOn(console, 'error').mockImplementation(() => {});

      const { reste } = await consommerStockLots({ id_produit: 7, id_cooperative: 1, quantite: 5, transaction: {}, commande: { id: 1 } });

      expect(reste).toBe(0);
      expect(Historiquesmembersstocks.decrement).toHaveBeenCalled();
      erreur.mockRestore();
    });
  });
});
