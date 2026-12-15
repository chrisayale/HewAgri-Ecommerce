import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));
jest.mock('../../__services/serives.all', () => ({ Services: {} }));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.commandeslots', () => ({ CommandesLots: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.typelivraison', () => ({ Typelivraisons: mockModel() }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.codelivraison', () => ({ Codelivraisons: mockModel() }));

import { __controllerCommandes } from '../controller.commandes';
import { Commandes } from '../../__models/model.commandes';
import { CommandesLots } from '../../__models/model.commandeslots';

const row = (d: Record<string, any>) => ({ toJSON: () => d });
function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe('controller.commandes ventesbymember', () => {
  beforeEach(() => jest.clearAllMocks());

  it("limite aux ventes de la coopérative active et attribue au prorata", async () => {
    (CommandesLots.findAll as jest.Mock).mockResolvedValue([row({ id_commande: 7, qte: 2 })]);
    (CommandesLots.findOne as jest.Mock).mockResolvedValue(row({ createdAt: '2026-12-15T09:00:00Z' }));
    (Commandes.findAll as jest.Mock).mockResolvedValue([row({ id: 7, transaction: 'VNT-7', state: 4, qte: 4, prix_total: 8000, prix_unit: 2000, montant_net_producteur: 7000 })]);
    const res = mockRes();

    await __controllerCommandes.ventesbymember({ params: { id_membre: '34' }, currentuser: { __id: 3, roles: [3], id_cooperative: 1 } } as unknown as Request, res);

    expect(CommandesLots.findAll).toHaveBeenCalledWith(expect.objectContaining({ where: { id_membre: 34, id_cooperative: 1 } }));
    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.count).toBe(1);
    expect(body.rows[0]).toEqual(expect.objectContaining({ qte_membre: 2, montant_brut: 4000, net_producteur: 3500 }));
    expect(body.synthese.chiffre_affaires).toBe(4000);
    expect(body.tracabilite_depuis).toBe('2026-12-15T09:00:00Z');
  });

  it('renvoie une liste vide sans interroger les commandes quand aucun lot n\'est tracé', async () => {
    (CommandesLots.findAll as jest.Mock).mockResolvedValue([]);
    (CommandesLots.findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();

    await __controllerCommandes.ventesbymember({ params: { id_membre: '34' }, currentuser: { __id: 3, roles: [3], id_cooperative: 1 } } as unknown as Request, res);

    expect(Commandes.findAll).not.toHaveBeenCalled();
    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body).toEqual(expect.objectContaining({ count: 0, rows: [], tracabilite_depuis: null }));
  });
});
