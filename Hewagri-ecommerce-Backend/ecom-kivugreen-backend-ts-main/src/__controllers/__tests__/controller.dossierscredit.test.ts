import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M {}
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.parcelles', () => ({ Parcelles: mockModel() }));
jest.mock('../../__models/model.credits', () => ({ Credits: mockModel() }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));

import { __controllersDossiersCredit } from '../controller.dossierscredit';
import { Users } from '../../__models/model.users';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Parcelles } from '../../__models/model.parcelles';
import { Credits } from '../../__models/model.credits';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Configs } from '../../__models/model.configs';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>, Model: any = Users) {
  const r: any = new Model();
  r.toJSON = () => data;
  return r;
}

describe('controller.dossierscredit.brouillonMembre', () => {
  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    ((Hasmembers as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    ((Parcelles as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Credits as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Historiquesmembersstocks as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Configs as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_change: 2800 }, Configs));
  });

  it('404s when the member does not exist', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { id_membre: '999' } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.brouillonMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('assembles identity/parcelles/vie_cooperative and flags everything request-specific as _a_completer', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({
      nom: 'Mukeba', postnom: 'Jean', prenom: 'Kalala', phone: '+243810000000',
      annee_adhesion: 2019, statut_verification: 'verifie', consent_accepted: true,
    }));
    ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({ is_payed: 1 }, Hasmembers));
    ((Parcelles as any).findAll as jest.Mock).mockResolvedValue([row({ code_parcelle: 'PAR-001' })]);

    const req = { params: { id_membre: '1' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.brouillonMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.type).toBe('membre');
    expect(d.demandeur.membre_depuis).toBe('2019-01-01');
    expect(d.vie_cooperative).toEqual({ cotisations_a_jour: true });
    expect(d.pieces_disponibles.identite_verifiee).toBe(true);
    expect(d.parcelles).toHaveLength(1);
    // Rien de connu sur la demande elle-même : toujours à compléter.
    expect(d._a_completer).toContain('demande.montant_cdf');
    expect(d._a_completer).toContain('garanties');
    // Aucune livraison -> signalé explicitement plutôt qu'une saisons vide silencieuse.
    expect(d._a_completer.some((x: string) => x.startsWith('saisons'))).toBe(true);
  });

  it('flags KYC as à compléter when the member is not yet verified', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ statut_verification: 'en_attente' }));

    const req = { params: { id_membre: '1' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.brouillonMembre(req, res);

    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.pieces_disponibles.identite_verifiee).toBe(false);
    expect(d._a_completer.some((x: string) => x.includes('identite_verifiee'))).toBe(true);
  });

  it('aggregates real season data from Historiquesmembersstocks and flags missing prices without fabricating a figure', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({}));
    ((Historiquesmembersstocks as any).findAll as jest.Mock).mockResolvedValue([
      row({ date_production: '2025-09-10', qte: 100, montant_cdf: 50000 }),
      row({ date_production: '2025-09-20', qte: 20, montant_cdf: null }), // livraison antérieure au correctif de prix
    ]);

    const req = { params: { id_membre: '1' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.brouillonMembre(req, res);

    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.saisons).toEqual([{ code: 'A', annee: 2025, quantite_vendue_kg: 120, ventes_cdf: 50000 }]);
    expect(d._a_completer.some((x: string) => x.includes('ventes_cdf'))).toBe(true);
  });
});

describe('controller.dossierscredit.indicateursCooperative', () => {
  beforeEach(() => {
    ((Credits as any).findAll as jest.Mock).mockReset();
    ((Hasmembers as any).findAll as jest.Mock).mockReset();
    ((Users as any).findAll as jest.Mock).mockReset();
  });

  it('calcule taux de remboursement interne et composition, et liste la gouvernance manquante', async () => {
    ((Credits as any).findAll as jest.Mock).mockResolvedValue([
      row({ statut_remboursement: 'solde' }),
      row({ statut_remboursement: 'defaut' }),
    ]);
    ((Hasmembers as any).findAll as jest.Mock).mockResolvedValue([
      row({ TblEcomUserId: 1 }), row({ TblEcomUserId: 2 }),
    ]);
    ((Users as any).findAll as jest.Mock).mockResolvedValue([
      row({ sexe: 'F' }), row({ sexe: 'M' }),
    ]);

    const req = { params: { id_cooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.indicateursCooperative(req, res);

    expect((Credits as any).findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_cooperative: '5', type_credit: 'member' },
    }));
    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.taux_remboursement_interne_pct).toBe(50);
    expect(d.membres_actifs).toBe(2);
    expect(d.femmes).toBe(1);
    expect(d._a_completer).toContain('date_creation');
    expect(d._a_completer.some((x: string) => x.includes('taux_remboursement_interne_pct'))).toBe(false);
  });

  it('ne fabrique pas un taux à 0% quand aucun crédit membre n\'est clôturé', async () => {
    ((Credits as any).findAll as jest.Mock).mockResolvedValue([]);
    ((Hasmembers as any).findAll as jest.Mock).mockResolvedValue([]);

    const req = { params: { id_cooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.indicateursCooperative(req, res);

    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.taux_remboursement_interne_pct).toBeNull();
    expect(d._a_completer.some((x: string) => x.includes('taux_remboursement_interne_pct'))).toBe(true);
  });
});
