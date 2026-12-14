import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), findAndCountAll: jest.fn(), create: jest.fn(), update: jest.fn(), destroy: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.categories', () => ({ Categories: mockModel() }));
jest.mock('../../__models/model.souscategories', () => ({ Souscategories: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__services/services.images', () => ({
  ServiceImage: {
    onUploadImage: jest.fn(({ callBack }: any) =>
      callBack(undefined, { code: 200, data: { filename: 'x.png', fullpath: '/uploads/x.png' } })
    ),
  },
}));

import { __controllerProduits } from '../controller.produits';
import { Produits } from '../../__models/model.produits';
import { Hasproducts } from '../../__models/model.hasproducts';
import { Commandes } from '../../__models/model.commandes';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function reqAvecFichier(body: Record<string, any>, files: Record<string, any> = { image: [{}] }) {
  return { body, files, currentuser: { __id: 1 } } as unknown as Request;
}

beforeEach(() => {
  (Produits as any).create.mockReset();
  (Produits as any).update.mockReset();
  (Produits as any).destroy.mockReset();
  (Produits as any).findAndCountAll.mockReset().mockResolvedValue({ count: 0, rows: [] });
  (Hasproducts as any).findOne.mockReset().mockResolvedValue(null);
  (Commandes as any).findOne.mockReset().mockResolvedValue(null);
});

describe('controller.produits.add (réservé au super_admin via superAdminOnly sur la route)', () => {
  it('rejette une methode_gestion_stock invalide', async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1', methode_gestion_stock: 'LIFO' }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it("crée le produit avec les valeurs par défaut (actif_marketplace/actif_production=true, methode_gestion_stock='FIFO')", async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1' }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.actif_marketplace).toBe(true);
    expect(payload.actif_production).toBe(true);
    expect(payload.methode_gestion_stock).toBe('FIFO');
  });

  it('accepte FEFO et les flags explicites', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Tomate', id_unity: '1', id_category: '1', methode_gestion_stock: 'FEFO',
      actif_marketplace: 'false', actif_production: 'true',
    }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.methode_gestion_stock).toBe('FEFO');
    expect(payload.actif_marketplace).toBe(false);
    expect(payload.actif_production).toBe(true);
  });

  it("rejette l'absence de l'image principale même si d'autres fichiers sont envoyés", async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1' }, { image2: [{}] }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it('upload les 3 images (image/image2/image3) quand elles sont fournies', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier(
      { produit: 'Maïs', id_unity: '1', id_category: '1' },
      { image: [{}], image2: [{}], image3: [{}] }
    ), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.image).toBe('/uploads/x.png');
    expect(payload.image2).toBe('/uploads/x.png');
    expect(payload.image3).toBe('/uploads/x.png');
  });

  it('image2/image3 restent undefined quand non fournies (compatibilité préservée)', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1' }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.image2).toBeUndefined();
    expect(payload.image3).toBeUndefined();
  });

  it('applique les valeurs par défaut unite_mesure=kg/equivalence_kg=1/qte_min_commande=1', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1' }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.unite_mesure).toBe('kg');
    expect(payload.equivalence_kg).toBe(1);
    expect(payload.qte_min_commande).toBe(1);
  });

  it('accepte unite_mesure/equivalence_kg/qte_min_commande explicites (ex. 1 sac = 170 kg)', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Maïs', id_unity: '1', id_category: '1',
      unite_mesure: 'sac', equivalence_kg: '170', qte_min_commande: '5',
    }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.unite_mesure).toBe('sac');
    expect(payload.equivalence_kg).toBe(170);
    expect(payload.qte_min_commande).toBe(5);
  });

  it('rejette equivalence_kg <= 0', async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1', equivalence_kg: '0' }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it('rejette qte_min_commande < 1', async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({ produit: 'Maïs', id_unity: '1', id_category: '1', qte_min_commande: '0' }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it('persiste les caractéristiques (variete/origine/qualite/conditionnement/conservation/libres)', async () => {
    (Produits as any).create.mockResolvedValue({});
    const res = mockRes();
    const caracteristiques = {
      variete: 'Arabica', origine: 'Kivu', qualite: 'Grade A',
      conditionnement: 'Sac jute 50kg', conservation: 'Lieu sec et ventilé',
      libres: [{ cle: 'Humidité', valeur: '12%' }],
    };
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Café', id_unity: '1', id_category: '1',
      caracteristiques: JSON.stringify(caracteristiques),
    }), res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).create.mock.calls[0][0];
    expect(payload.caracteristiques).toEqual(caracteristiques);
  });

  it('rejette des caractéristiques libres sans cle/valeur', async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Café', id_unity: '1', id_category: '1',
      caracteristiques: JSON.stringify({ libres: [{ cle: '', valeur: '12%' }] }),
    }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it('rejette plus de 10 caractéristiques libres', async () => {
    const res = mockRes();
    const libres = Array.from({ length: 11 }, (_, i) => ({ cle: `k${i}`, valeur: `v${i}` }));
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Café', id_unity: '1', id_category: '1',
      caracteristiques: JSON.stringify({ libres }),
    }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });

  it('rejette caracteristiques non-objet (ex. tableau)', async () => {
    const res = mockRes();
    await __controllerProduits.add(reqAvecFichier({
      produit: 'Café', id_unity: '1', id_category: '1',
      caracteristiques: JSON.stringify(['pas', 'un', 'objet']),
    }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).create).not.toHaveBeenCalled();
  });
});

describe('controller.produits.update (réservé au super_admin)', () => {
  it('rejette une methode_gestion_stock invalide', async () => {
    const req = { params: { idproduit: '1' }, body: { methode_gestion_stock: 'LIFO' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).update).not.toHaveBeenCalled();
  });

  it('normalise actif_marketplace/actif_production envoyés en chaînes', async () => {
    (Produits as any).update.mockResolvedValue([1]);
    const req = { params: { idproduit: '1' }, body: { actif_marketplace: 'false', actif_production: 'true' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).update.mock.calls[0][0];
    expect(payload.actif_marketplace).toBe(false);
    expect(payload.actif_production).toBe(true);
  });

  it('accepte FEFO', async () => {
    (Produits as any).update.mockResolvedValue([1]);
    const req = { params: { idproduit: '1' }, body: { methode_gestion_stock: 'FEFO' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('rejette equivalence_kg <= 0', async () => {
    const req = { params: { idproduit: '1' }, body: { equivalence_kg: '-5' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).update).not.toHaveBeenCalled();
  });

  it('rejette qte_min_commande < 1', async () => {
    const req = { params: { idproduit: '1' }, body: { qte_min_commande: '0' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).update).not.toHaveBeenCalled();
  });

  it('normalise equivalence_kg/qte_min_commande envoyés en chaînes (multipart)', async () => {
    (Produits as any).update.mockResolvedValue([1]);
    const req = { params: { idproduit: '1' }, body: { equivalence_kg: '170', qte_min_commande: '5', unite_mesure: 'sac' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    const payload = (Produits as any).update.mock.calls[0][0];
    expect(payload.equivalence_kg).toBe(170);
    expect(payload.qte_min_commande).toBe(5);
    expect(payload.unite_mesure).toBe('sac');
  });

  it('parse et persiste des caractéristiques envoyées en JSON string (multipart)', async () => {
    (Produits as any).update.mockResolvedValue([1]);
    const req = { params: { idproduit: '1' }, body: { caracteristiques: JSON.stringify({ variete: 'Bourbon' }) } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    const payload = (Produits as any).update.mock.calls[0][0];
    expect(payload.caracteristiques).toEqual({ variete: 'Bourbon' });
  });

  it('rejette des caractéristiques invalides à la modification', async () => {
    const req = { params: { idproduit: '1' }, body: { caracteristiques: JSON.stringify({ variete: 42 }) } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).update).not.toHaveBeenCalled();
  });

  it("remplace l'image fournie et laisse les autres champs image inchangés (update() accepte désormais le multipart)", async () => {
    (Produits as any).update.mockResolvedValue([1]);
    const req = { params: { idproduit: '1' }, body: {}, files: { image2: [{}] } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    const payload = (Produits as any).update.mock.calls[0][0];
    expect(payload.image2).toBe('/uploads/x.png');
    expect(payload.image).toBeUndefined();
    expect(payload.image3).toBeUndefined();
  });

  it("rejette un body vide sans fichier (aucune information à mettre à jour)", async () => {
    const req = { params: { idproduit: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.update(req, res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Produits as any).update).not.toHaveBeenCalled();
  });
});

describe('controller.produits.list (?scope=production filtre actif_production)', () => {
  it('sans scope : liste complète (usage admin)', async () => {
    const req = { query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.list(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect((Produits as any).findAndCountAll.mock.calls[0][0].where).toEqual({});
  });

  it("scope=production : filtre actif_production:true (écran d'enregistrement de production)", async () => {
    const req = { query: { scope: 'production' } } as unknown as Request;
    const res = mockRes();

    await __controllerProduits.list(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect((Produits as any).findAndCountAll.mock.calls[0][0].where).toEqual({ actif_production: true });
  });
});

describe('controller.produits.delete (réservé au super_admin, dépendances gérées)', () => {
  function req(idproduit = '1') {
    return { params: { idproduit } } as unknown as Request;
  }

  it('supprime le produit quand aucune dépendance (stock/commande) n\'existe', async () => {
    (Produits as any).destroy.mockResolvedValue(1);
    const res = mockRes();

    await __controllerProduits.delete(req(), res, (() => {}) as any);

    expect((Produits as any).destroy).toHaveBeenCalledWith({ where: { id: '1' } });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('bloque la suppression si une coopérative a encore du stock actif pour ce produit', async () => {
    (Hasproducts as any).findOne.mockResolvedValue({ id: 5, qte: 10 });
    const res = mockRes();

    await __controllerProduits.delete(req(), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(409);
    expect((Produits as any).destroy).not.toHaveBeenCalled();
  });

  it('bloque la suppression si le produit est référencé par une commande existante', async () => {
    (Commandes as any).findOne.mockResolvedValue({ id: 9 });
    const res = mockRes();

    await __controllerProduits.delete(req(), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(409);
    expect((Produits as any).destroy).not.toHaveBeenCalled();
  });

  it('renvoie 404 si le produit à supprimer est introuvable', async () => {
    (Produits as any).destroy.mockResolvedValue(0);
    const res = mockRes();

    await __controllerProduits.delete(req('999'), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});
