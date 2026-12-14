import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), upsert: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.fraistransferts', () => ({ FraisTransferts: mockModel() }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { enregistrerAudit: jest.fn().mockResolvedValue(undefined) } }));

import { __controllerFraisTransfert } from '../controller.fraistransfert';
import { FraisTransferts } from '../../__models/model.fraistransferts';
import { Hasproducts } from '../../__models/model.hasproducts';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(Model: any, data: Record<string, any>) {
  const instance: any = new Model();
  instance.toJSON = () => data;
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.fraistransfert.lister - statut configuré/non configuré', () => {
  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();
    await __controllerFraisTransfert.lister({ params: { idcooperative: '99' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('liste les produits de la coopérative avec leur statut de configuration', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { id: 5 }));
    (Hasproducts.findAll as jest.Mock).mockResolvedValue([
      row(Hasproducts, { TblEcomProduitId: 1, __tbl_ecom_produit: { produit: 'Maïs', unite_mesure: 'sac' } }),
      row(Hasproducts, { TblEcomProduitId: 2, __tbl_ecom_produit: { produit: 'Riz', unite_mesure: 'kg' } }),
    ]);
    (FraisTransferts.findAll as jest.Mock).mockResolvedValue([
      row(FraisTransferts, { id_produit: 1, montant_cdf: 500 }),
    ]);

    const res = mockRes();
    await __controllerFraisTransfert.lister({ params: { idcooperative: '5' } } as unknown as Request, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.nombre_non_configures).toBe(1);
    expect(payload.produits.find((p: any) => p.id_produit === 1).configure).toBe(true);
    expect(payload.produits.find((p: any) => p.id_produit === 2).configure).toBe(false);
  });
});

describe('controller.fraistransfert.configurer - validation + audit', () => {
  function fakeReq(body: any) {
    return { params: { idcooperative: '5', idproduit: '1' }, body, currentuser: { __id: 9, roles: [1] } } as unknown as Request;
  }

  it('406 avec un montant négatif', async () => {
    const res = mockRes();
    await __controllerFraisTransfert.configurer(fakeReq({ montant_cdf: -100 }), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(FraisTransferts.upsert).not.toHaveBeenCalled();
  });

  it('configure le frais de transfert et journalise une création (pas de ligne préexistante)', async () => {
    (FraisTransferts.findOne as jest.Mock).mockResolvedValue(null);
    (FraisTransferts.upsert as jest.Mock).mockResolvedValue([row(FraisTransferts, { id: 1, montant_cdf: 500 })]);

    const res = mockRes();
    await __controllerFraisTransfert.configurer(fakeReq({ montant_cdf: 500 }), res);

    expect(FraisTransferts.upsert).toHaveBeenCalledWith(expect.objectContaining({ id_cooperative: 5, id_produit: 1, montant_cdf: 500 }), expect.anything());
    expect(Services.enregistrerAudit).toHaveBeenCalledWith(expect.objectContaining({ entite: 'FraisTransfert', action: 'creation' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('journalise une modification quand une ligne existait déjà', async () => {
    (FraisTransferts.findOne as jest.Mock).mockResolvedValue(row(FraisTransferts, { id: 1, montant_cdf: 300 }));
    (FraisTransferts.upsert as jest.Mock).mockResolvedValue([row(FraisTransferts, { id: 1, montant_cdf: 600 })]);

    const res = mockRes();
    await __controllerFraisTransfert.configurer(fakeReq({ montant_cdf: 600 }), res);

    expect(Services.enregistrerAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'modification' }));
  });
});
