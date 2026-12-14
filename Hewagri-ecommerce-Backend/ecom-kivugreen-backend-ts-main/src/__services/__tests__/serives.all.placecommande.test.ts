import { Request, Response } from 'express';

/**
 * Services.placecommande (requirements 2 & 3 of the client-account/checkout
 * audit): identité achat invité ET achat avec un compte existant (quel que
 * soit son rôle - agriculteur, banque partenaire, etc. - jamais restreint).
 * Toutes les dépendances DB/réseau sont mockées (voir controller.produits.test.ts
 * pour le même style de mock léger) ; seules les fonctions PURES (validerLigneCommande,
 * calculerCommissionVente, fillphone) tournent réellement.
 */

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn(),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), decrement: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: mockModel({ findOrCreate: jest.fn().mockResolvedValue([{}, true]) }) }));
jest.mock('../../__helpers/helper.stockexit', () => ({ consommerStockLots: jest.fn().mockResolvedValue({}) }));
jest.mock('../services.payements', () => ({ Payements: { pay: jest.fn() } }));
jest.mock('../services.scheduler', () => ({ Scheduler: { checkPayement: jest.fn().mockResolvedValue({ code: 200 }) } }));
jest.mock('axios', () => jest.fn().mockResolvedValue({ status: 200, data: {} }));

import { Services } from '../serives.all';
import { Users } from '../../__models/model.users';
import { Hasproducts } from '../../__models/model.hasproducts';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Commandes } from '../../__models/model.commandes';
import { Configs } from '../../__models/model.configs';
import { PreparationsCommande } from '../../__models/model.preparationscommande';
import { Payements } from '../services.payements';
import { connect } from '../../__databases/connecte';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function fakeHasproduct() {
  const row: any = new (Hasproducts as any)();
  row.toJSON = () => ({
    id: 1,
    qte_en_ligne: 50,
    prix_unitaire: 1000,
    prix_plus_commission: 1100,
    currency: 'CDF',
    TblEcomProduitId: 9,
    __tbl_ecom_produit: { id: 9, produit: 'Maïs', qte_min_commande: 1, id_unity: 2 },
    __tbl_ecom_unitesmesure: { unity: 'kg' },
    __tbl_ecom_stock: { id: 3, transaction: 't' },
    __tbl_ecom_cooperative: { id: 4, cooperative: 'Coop A' },
  });
  return row;
}

function fakeUser(overrides: { id: number; phone: string; email?: string; nom: string }) {
  const row: any = new (Users as any)();
  row.toJSON = () => overrides;
  return row;
}

beforeEach(() => {
  (connect.transaction as jest.Mock).mockReset().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() });
  (Hasproducts.findOne as jest.Mock).mockReset().mockResolvedValue(fakeHasproduct());
  (Hasproducts.decrement as jest.Mock).mockReset().mockResolvedValue(undefined);
  (Cooperatives.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ taux_commission_vente: 5 }) });
  (Commandes.create as jest.Mock).mockReset().mockImplementation(async (payload: any) => {
    const row: any = new (Commandes as any)();
    Object.assign(row, payload);
    return row;
  });
  (Configs.findAll as jest.Mock).mockReset().mockResolvedValue([{ toJSON: () => ({ taux_change: 3000, commission_price: 0 }) }]);
  (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05 }) });
  (Users.findOne as jest.Mock).mockReset();
  (Payements.pay as jest.Mock).mockReset().mockResolvedValue({ code: 200, data: {}, message: 'ok' });
  (PreparationsCommande.findOrCreate as jest.Mock).mockReset().mockResolvedValue([{}, true]);
});

const baseBody = {
  items: [{ id_produit: 9, qte: 10 }],
  type_livraison: 1,
  currency_payement: 'CDF',
};

describe('Services.placecommande - mode invité (sans compte)', () => {
  it('rejette la commande invité sans guest_nom/guest_phone (406), sans toucher à la DB', async () => {
    const req = { body: baseBody } as unknown as Request; // pas de currentuser => invité
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });

    expect(res.status).toHaveBeenCalledWith(406);
    expect(Hasproducts.findOne).not.toHaveBeenCalled();
  });

  it('crée la commande invité : createdby NULL et le nom gardé dans description', async () => {
    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001' },
    } as unknown as Request; // pas de currentuser => invité
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(Commandes.create).toHaveBeenCalled();
    const payload = (Commandes.create as jest.Mock).mock.calls[0][0];
    expect(payload.createdby).toBeUndefined();
    expect(payload.description).toBe('Invité: Alice Mbuyi');

    // Une "expédition" (PreparationsCommande) doit exister pour que la
    // coopérative la voie sur son POS - même pour une commande invité.
    expect(PreparationsCommande.findOrCreate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id_cooperative: 4 }) })
    );
  });

  it('ventile automatiquement le paiement : commission KivuGreen (5%) + net dû à la coopérative', async () => {
    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    const payload = (Commandes.create as jest.Mock).mock.calls[0][0];
    // prix_total = prix_plus_commission(1100) * qte(10) = 11000 CDF (pas de conversion, même devise)
    expect(payload.prix_total).toBe(11000);
    expect(payload.taux_commission_kivugreen_applique).toBe(0.05);
    expect(payload.montant_commission_kivugreen).toBe(550);
    expect(payload.montant_net_cooperative).toBe(10450);
  });
});

describe('Services.placecommande - achat avec un compte existant (tout rôle)', () => {
  it("laisse un compte agriculteur (rôle 4, pas 'client') passer commande, rattachée à son id", async () => {
    (Users.findOne as jest.Mock).mockResolvedValue(
      fakeUser({ id: 55, phone: '0820000002', nom: 'Joseph Farmer' })
    );

    const req = {
      body: baseBody,
      currentuser: { __id: 55, roles: [4] }, // agent/agriculteur, PAS le rôle client (5)
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(Commandes.create).toHaveBeenCalled();
    const payload = (Commandes.create as jest.Mock).mock.calls[0][0];
    expect(payload.createdby).toBe(55);
    expect(payload.description).toBeUndefined();
  });
});
