/**
 * Services.appliquerFraisTransfert (serives.all.ts) - décoration batch des
 * produits marketplace avec "Prix coopérative + Frais de transfert = Prix
 * e-commerce" (voir controller.marketplaces.ts, les 6 endpoints de
 * catalogue/recherche/détail l'utilisent tous).
 */
jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}), transaction: jest.fn() },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.fraistransferts', () => ({ FraisTransferts: mockModel() }));

import { Services } from '../serives.all';
import { FraisTransferts } from '../../__models/model.fraistransferts';

beforeEach(() => jest.clearAllMocks());

describe('Services.appliquerFraisTransfert', () => {
  it('ajoute le frais configuré au prix coopérative pour calculer le prix e-commerce', async () => {
    (FraisTransferts.findAll as jest.Mock).mockResolvedValue([
      { toJSON: () => ({ id_cooperative: 5, id_produit: 1, montant_cdf: 200 }) },
    ]);

    const produits = [{ TblEcomCooperativeId: 5, TblEcomProduitId: 1, prix_plus_commission: 1000 }];
    const [resultat] = await Services.appliquerFraisTransfert({ produits });

    expect(resultat.prix_cooperative).toBe(1000);
    expect(resultat.frais_transfert).toBe(200);
    expect(resultat.prix_ecommerce).toBe(1200);
  });

  it('retombe sur frais_transfert=0 quand rien n\'est configuré pour ce couple coopérative/produit', async () => {
    (FraisTransferts.findAll as jest.Mock).mockResolvedValue([]);

    const produits = [{ TblEcomCooperativeId: 5, TblEcomProduitId: 1, prix_plus_commission: 1000 }];
    const [resultat] = await Services.appliquerFraisTransfert({ produits });

    expect(resultat.frais_transfert).toBe(0);
    expect(resultat.prix_ecommerce).toBe(1000);
  });

  it('une seule requête batch pour plusieurs produits (jamais une par produit)', async () => {
    (FraisTransferts.findAll as jest.Mock).mockResolvedValue([]);

    const produits = [
      { TblEcomCooperativeId: 5, TblEcomProduitId: 1, prix_plus_commission: 1000 },
      { TblEcomCooperativeId: 5, TblEcomProduitId: 2, prix_plus_commission: 2000 },
    ];
    await Services.appliquerFraisTransfert({ produits });

    expect(FraisTransferts.findAll).toHaveBeenCalledTimes(1);
  });
});
