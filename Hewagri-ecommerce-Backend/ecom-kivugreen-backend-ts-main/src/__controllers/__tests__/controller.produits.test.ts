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
jest.mock('../../__services/services.images', () => ({
  ServiceImage: {
    onUploadImage: jest.fn(({ callBack }: any) =>
      callBack(undefined, { code: 200, data: { filename: 'x.png', fullpath: '/uploads/x.png' } })
    ),
  },
}));

import { __controllerProduits } from '../controller.produits';
import { Produits } from '../../__models/model.produits';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function reqAvecFichier(body: Record<string, any>) {
  return { body, files: { file: [{}] }, currentuser: { __id: 1 } } as unknown as Request;
}

beforeEach(() => {
  (Produits as any).create.mockReset();
  (Produits as any).update.mockReset();
  (Produits as any).findAndCountAll.mockReset().mockResolvedValue({ count: 0, rows: [] });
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
