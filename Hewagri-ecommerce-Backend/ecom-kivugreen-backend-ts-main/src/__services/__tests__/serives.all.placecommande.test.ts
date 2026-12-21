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
jest.mock('../../__models/model.livraisons', () => ({ Livraisons: mockModel() }));
jest.mock('../../__models/model.typelivraison', () => ({ Typelivraisons: mockModel() }));
jest.mock('../../__models/model.zoneslivraison', () => ({ ZonesLivraison: mockModel() }));
jest.mock('../../__models/model.transporteurs', () => ({ Transporteurs: mockModel({ findAll: jest.fn().mockResolvedValue([]) }) }));
jest.mock('../../__models/model.centres', () => ({ Centres: mockModel({ findAll: jest.fn().mockResolvedValue([]) }), TrajetsReseau: mockModel({ findAll: jest.fn().mockResolvedValue([]) }) }));
jest.mock('../../__models/model.fraistransferts', () => ({ FraisTransferts: mockModel() }));
jest.mock('../../__models/model.smslogs', () => ({ SmsLogs: mockModel() }));
jest.mock('../../__models/model.auditlogs', () => ({ AuditLogs: mockModel() }));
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
import { Livraisons } from '../../__models/model.livraisons';
import { FraisTransferts } from '../../__models/model.fraistransferts';
import { Typelivraisons } from '../../__models/model.typelivraison';
import { ZonesLivraison } from '../../__models/model.zoneslivraison';
import { Transporteurs } from '../../__models/model.transporteurs';
import { Centres, TrajetsReseau } from '../../__models/model.centres';
import { Payements } from '../services.payements';
import { connect } from '../../__databases/connecte';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function fakeHasproduct(cooperative: Record<string, any> = { id: 4, cooperative: 'Coop A' }) {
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
    __tbl_ecom_cooperative: cooperative,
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
  (Livraisons.create as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ id: 1 }) });
  (FraisTransferts.findOne as jest.Mock).mockReset().mockResolvedValue(null);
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

  it('Prix e-commerce = Prix coopérative + Frais de transfert : le frais configuré est ajouté au prix de la ligne et snapshoté', async () => {
    (FraisTransferts.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ montant_cdf: 50 }) });

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    const payload = (Commandes.create as jest.Mock).mock.calls[0][0];
    // prix_plus_commission(1100) + frais_transfert(50) = 1150, * qte(10) = 11500 CDF.
    expect(payload.prix_total).toBe(11500);
    expect(payload.frais_transfert_unitaire).toBe(50);
    expect(payload.frais_transfert_total).toBe(500);
  });

  it('inclut le prix de livraison (mode domicile) dans le montant total facturé et crée la Livraison', async () => {
    (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05, prix_livraison_domicile: 2000 }) });

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'domicile', shipped_to: 'Av. du Lac 12, Goma' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(Livraisons.create).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'domicile', prix_livraison: 2000, currency: 'CDF' }),
      expect.anything()
    );
    // Montant produits (11000) + frais de livraison (2000) = 13000.
    expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 13000 }));
  });

  it('refuse une livraison à domicile sans adresse (rien créé, rien débité)', async () => {
    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'domicile', shipped_to: '  ' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });

    expect(res.status).toHaveBeenCalledWith(406);
    expect(Commandes.create).not.toHaveBeenCalled();
    expect(Payements.pay).not.toHaveBeenCalled();
  });

  it('facture le tarif de la méthode choisie (celui affiché au client) en plus du supplément de modalité', async () => {
    (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05, prix_livraison_domicile: 2000 }) });
    (Typelivraisons.findAll as jest.Mock).mockResolvedValueOnce([{ toJSON: () => ({ id: 1, frais_livraison: 5000 }) }]);

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'domicile', shipped_to: 'Av. du Lac 12, Goma' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(Livraisons.create).toHaveBeenCalledWith(
      expect.objectContaining({ prix_livraison: 7000, adresse_livraison: 'Av. du Lac 12, Goma' }),
      expect.anything()
    );
    // Montant produits (11000) + méthode (5000) + modalité domicile (2000).
    expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 18000 }));
  });

  it('transport par trajet : applique le transporteur choisi sur le trajet de l\'admin depuis le centre de la coopérative, et fige le trajet', async () => {
    (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05, taux_change: 2800 }) });
    (ZonesLivraison.findOne as jest.Mock).mockResolvedValueOnce({ toJSON: () => ({
      id: 7, ville: 'Goma', est_entrepot: true, prix_kg: 50, forfait_entrepot: 0, forfait_proximite: 2000, forfait_domicile: 5000, delai_min_jours: 1, delai_max_jours: 2, actif: true,
    }) });
    // Réseau de l'admin : centre de Mutwanga (Beni) → Goma, 2 jours.
    (Centres.findAll as jest.Mock).mockResolvedValueOnce([{ id: 3, nom: 'Centre de Mutwanga', type: 'collecte', ville: 'Beni', adresse: 'Av. Mutwanga 3', actif: true }]);
    (TrajetsReseau.findAll as jest.Mock).mockResolvedValueOnce([{ id: 9, id_centre_depart: 3, id_zone_arrivee: 7, id_centre_arrivee: null, delai: 2, delai_unite: 'jour', actif: true }]);
    // Les transporteurs ont seulement fixé leur prix sur ce trajet.
    (Transporteurs.findAll as jest.Mock).mockResolvedValueOnce([
      { id: 21, nom: 'Kivu Trans', phone: '0810000009', trajets: [{ id_trajet: 9, prix: 80, unite: 'kg', devise: 'CDF' }] },
      { id: 22, nom: 'Lac Express', phone: null, trajets: [{ id_trajet: 9, prix: 60, unite: 'kg', devise: 'CDF' }] },
    ]);
    // La coopérative du produit a choisi ce centre dans le POS.
    (Hasproducts.findOne as jest.Mock).mockResolvedValue(fakeHasproduct({ id: 4, cooperative: 'Coop A', centre_collecte_ville: 'Beni', id_centre_collecte: 3 }));

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'entrepot', id_zone: 7, type_livraison: undefined, choix_transporteurs: { c3: 21 } },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    // 10 kg × 80 CDF (Kivu Trans, choisi par le client) ; entrepôt gratuit ; aucun service.
    const livraison = (Livraisons.create as jest.Mock).mock.calls[0][0];
    expect(livraison.prix_livraison).toBe(800);
    expect(livraison.service_livraison).toBeNull();
    expect(livraison.detail_frais.trajets).toEqual([expect.objectContaining({
      origine: 'Centre de Mutwanga (Beni)', destination: 'Goma', mode: 'transporteur', id_transporteur: 21, transporteur: 'Kivu Trans', montant_cdf: 800, delai_libelle: '2 jours',
      ids_cooperatives: [4], id_trajet: 9, adresse_depart: 'Av. Mutwanga 3', remise: 'Entrepôt KivuGreen de Goma',
    })]);
  });

  it('avec une zone ciblée : facture acheminement au kg + forfait de remise + service, et fige le détail', async () => {
    (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05 }) });
    (Typelivraisons.findAll as jest.Mock).mockResolvedValueOnce([{ toJSON: () => ({ id: 1, type: 'Livraison Standard', frais_livraison: 1000, lieux: ['Goma'] }) }]);
    (ZonesLivraison.findOne as jest.Mock).mockResolvedValueOnce({ toJSON: () => ({
      id: 7, ville: 'Goma', est_entrepot: true, prix_kg: 50, forfait_entrepot: 0, forfait_proximite: 2000, forfait_domicile: 5000, delai_min_jours: 1, delai_max_jours: 2, actif: true,
    }) });

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'domicile', shipped_to: 'Av. du Lac 12', id_zone: 7 },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    // 10 unités x 1 kg x 50 = 500 ; + domicile 5000 ; + Standard 1000 = 6500.
    expect(Livraisons.create).toHaveBeenCalledWith(
      expect.objectContaining({ prix_livraison: 6500, id_zone: 7, zone_ville: 'Goma', service_livraison: 'Livraison Standard', poids_kg: 10 }),
      expect.anything()
    );
    expect(Payements.pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 11000 + 6500 }));
  });

  it("antifraude : un appel invité ne peut PAS saisir son propre prix de livraison (ignoré, tarif configuré appliqué)", async () => {
    (Configs.findOne as jest.Mock).mockReset().mockResolvedValue({ toJSON: () => ({ commission_price: 0.05, prix_livraison_domicile: 2000 }) });

    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'domicile', shipped_to: 'Av. du Lac 12, Goma', prix_livraison: 0 },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    // Le prix "saisi" à 0 est ignoré pour un invité : le tarif configuré (2000) prévaut.
    expect(Livraisons.create).toHaveBeenCalledWith(
      expect.objectContaining({ prix_livraison: 2000 }),
      expect.anything()
    );
  });

  it("retombe sur le mode 'entrepot' (frais par défaut) quand mode_livraison est absent ou invalide", async () => {
    const req = {
      body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001', mode_livraison: 'inconnu' },
    } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    await new Promise(process.nextTick);
    await new Promise(process.nextTick);

    expect(Livraisons.create).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'entrepot' }),
      expect.anything()
    );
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

describe('Services.placecommande - lancement du paiement FlexPay', () => {
  const lancer = async () => {
    const tr = { commit: jest.fn().mockResolvedValue(undefined), rollback: jest.fn().mockResolvedValue(undefined) };
    (connect.transaction as jest.Mock).mockResolvedValue(tr);
    const sms = jest.spyOn(Services, 'onSendSMS').mockResolvedValue({ code: 200, message: 'ok' } as any);
    const req = { body: { ...baseBody, guest_nom: 'Alice Mbuyi', guest_phone: '0810000001' } } as unknown as Request;
    const res = mockRes();
    await Services.placecommande({ req, res, next: jest.fn() as any, id_transaction: undefined });
    for (let i = 0; i < 5; i++) await new Promise(process.nextTick);
    const invitations = sms.mock.calls.filter(([a]: any) => /acceptez le paiement/.test(a.content));
    sms.mockRestore();
    return { tr, res, invitations };
  };

  it('FlexPay accepte : commande validée, puis invitation à valider sur le téléphone', async () => {
    const { tr, res, invitations } = await lancer();
    expect(tr.commit).toHaveBeenCalled();
    expect(tr.rollback).not.toHaveBeenCalled();
    expect(invitations).toHaveLength(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("FlexPay injoignable : commande annulée (stock rendu), aucune invitation, erreur claire au client", async () => {
    (Payements.pay as jest.Mock).mockRejectedValue({ code: 500, message: 'getaddrinfo ENOTFOUND backend.flexpay.cd' });
    const { tr, res, invitations } = await lancer();
    expect(tr.rollback).toHaveBeenCalled();
    expect(tr.commit).not.toHaveBeenCalled();
    expect(invitations).toHaveLength(0);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(JSON.stringify((res.json as jest.Mock).mock.calls[0][0])).toMatch(/rien n'a été débité/);
  });
});
