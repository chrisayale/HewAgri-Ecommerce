import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.livraisons', () => ({ Livraisons: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { enregistrerAudit: jest.fn().mockResolvedValue(undefined) } }));

import { __controllerLivraisons } from '../controller.livraisons';
import { Livraisons } from '../../__models/model.livraisons';
import { Commandes } from '../../__models/model.commandes';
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
  instance.update = jest.fn().mockImplementation(async (patch: any) => Object.assign(data, patch));
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.livraisons.getByTransaction', () => {
  it('404 si aucune livraison n\'existe pour cette transaction', async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();
    await __controllerLivraisons.getByTransaction({ params: { transaction: 'T1' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('retourne le bon de livraison avec le détail des lignes de commande', async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValue(row(Livraisons, { transaction: 'T1', mode: 'domicile', statut: 'en_attente' }));
    (Commandes.findAll as jest.Mock).mockResolvedValue([row(Commandes, { qte: 10, prix_total: 1000 })]);
    const res = mockRes();
    await __controllerLivraisons.getByTransaction({ params: { transaction: 'T1' } } as unknown as Request, res);
    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.mode).toBe('domicile');
    expect(payload.lignes).toHaveLength(1);
  });
});

describe('controller.livraisons.confirmerRemise - scan QR/code (antifraude)', () => {
  function fakeReq(body: any) {
    return { params: { transaction: 'T1' }, body, currentuser: { __id: 9, roles: [2] } } as unknown as Request;
  }

  it('406 avec un code de remise incorrect', async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValue(row(Livraisons, { id: 1, statut: 'en_attente', code_remise: 'BON' }));
    const res = mockRes();
    await __controllerLivraisons.confirmerRemise(fakeReq({ code_remise: 'MAUVAIS' }), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('confirme la remise avec le bon code et journalise l\'audit', async () => {
    const livraison = row(Livraisons, { id: 1, statut: 'en_attente', code_remise: 'BON' });
    (Livraisons.findOne as jest.Mock).mockResolvedValue(livraison);
    const res = mockRes();
    await __controllerLivraisons.confirmerRemise(fakeReq({ code_remise: 'BON' }), res);
    expect(livraison.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'remise' }));
    expect(Services.enregistrerAudit).toHaveBeenCalledWith(expect.objectContaining({ entite: 'Livraison', action: 'remise' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("406 si la livraison n'est pas (ou plus) en attente", async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValue(row(Livraisons, { id: 1, statut: 'remise', code_remise: 'BON' }));
    const res = mockRes();
    await __controllerLivraisons.confirmerRemise(fakeReq({ code_remise: 'BON' }), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.livraisons.confirmerOuverture - confirmation acheteur', () => {
  function fakeReq(body: any) {
    return { params: { transaction: 'T1' }, body } as unknown as Request;
  }

  it("406 tant que la livraison n'a pas été remise", async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValue(row(Livraisons, { id: 1, statut: 'en_attente', code_remise: 'BON' }));
    const res = mockRes();
    await __controllerLivraisons.confirmerOuverture(fakeReq({ code_remise: 'BON' }), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('confirme l\'ouverture sans anomalie', async () => {
    const livraison = row(Livraisons, { id: 1, statut: 'remise', code_remise: 'BON' });
    (Livraisons.findOne as jest.Mock).mockResolvedValue(livraison);
    const res = mockRes();
    await __controllerLivraisons.confirmerOuverture(fakeReq({ code_remise: 'BON' }), res);
    expect(livraison.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'ouverture_confirmee', anomalie_ouverture: null }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('confirme l\'ouverture en signalant une anomalie (colis endommagé)', async () => {
    const livraison = row(Livraisons, { id: 1, statut: 'remise', code_remise: 'BON' });
    (Livraisons.findOne as jest.Mock).mockResolvedValue(livraison);
    const res = mockRes();
    await __controllerLivraisons.confirmerOuverture(fakeReq({ code_remise: 'BON', anomalie: 'Sac déchiré à la livraison' }), res);
    expect(livraison.update).toHaveBeenCalledWith(expect.objectContaining({ anomalie_ouverture: 'Sac déchiré à la livraison' }));
  });
});
