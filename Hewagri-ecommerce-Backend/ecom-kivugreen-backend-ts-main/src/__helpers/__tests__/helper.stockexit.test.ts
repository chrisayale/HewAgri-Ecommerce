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

import { consommerStockLots } from '../helper.stockexit';
import { Produits } from '../../__models/model.produits';
import { Historiquesmembersstocks } from '../../__models/model.histories';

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
});
