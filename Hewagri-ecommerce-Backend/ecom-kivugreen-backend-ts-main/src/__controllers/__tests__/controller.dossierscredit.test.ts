import { Request, Response } from 'express';

jest.mock('../../__services/service.encaissements', () => ({ ...jest.requireActual('../../__services/service.encaissements'), ventesDirectesValidees: jest.fn().mockResolvedValue([]) }));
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
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.dossierscredit', () => ({ DossiersCredit: mockModel({ create: jest.fn().mockResolvedValue({}) }) }));

// Mock explicite : GenerationDossierError doit rester la VRAIE classe (les
// contrôleurs font `error instanceof GenerationDossierError`), seule
// genererDossier() est remplacée.
jest.mock('../../__helpers/helper.kivugreenRapport', () => {
  const actual = jest.requireActual('../../__helpers/helper.kivugreenRapport');
  return { ...actual, genererDossier: jest.fn() };
});

import { __controllersDossiersCredit } from '../controller.dossierscredit';
import { genererDossier, GenerationDossierError } from '../../__helpers/helper.kivugreenRapport';
import { Users } from '../../__models/model.users';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Parcelles } from '../../__models/model.parcelles';
import { Credits } from '../../__models/model.credits';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Configs } from '../../__models/model.configs';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Commandes } from '../../__models/model.commandes';
import { DossiersCredit } from '../../__models/model.dossierscredit';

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

describe('controller.dossierscredit.brouillonCooperative', () => {
  beforeEach(() => {
    ((Cooperatives as any).findOne as jest.Mock).mockReset();
    ((Commandes as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Credits as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Hasmembers as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Users as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Configs as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_change: 2800 }, Configs));
  });

  it('404s when the cooperative does not exist', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { id_cooperative: '999' } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.brouillonCooperative(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('assembles identity, real season sales, credits_anterieurs and governance indicators, flagging the rest', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({
      cooperative: 'Coop Wa Mama', sigle: 'CWM', isformel: 1,
    }, Cooperatives));
    ((Commandes as any).findAll as jest.Mock).mockResolvedValue([
      row({ date: '2025-09-10', prix_total: 1000, state: 4 }, Commandes),
    ]);
    ((Credits as any).findAll as jest.Mock)
      .mockResolvedValueOnce([row({ status: 1, statut_remboursement: 'solde', date_validation: '2024-01-01' }, Credits)]) // type_credit='cooperative'
      .mockResolvedValueOnce([row({ statut_remboursement: 'solde' }, Credits)]); // type_credit='member'
    ((Hasmembers as any).findAll as jest.Mock).mockResolvedValue([row({ TblEcomUserId: 1 }, Hasmembers)]);
    ((Users as any).findAll as jest.Mock).mockResolvedValue([row({ sexe: 'F' }, Users)]);

    const req = { params: { id_cooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.brouillonCooperative(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.type).toBe('cooperative');
    expect(d.cooperative.cooperative).toBe('Coop Wa Mama');
    expect(d.cooperative.membres_actifs).toBe(1);
    expect(d.cooperative.femmes).toBe(1);
    expect(d.cooperative.taux_remboursement_interne_pct).toBe(100);
    expect(d.saisons).toEqual([{ code: 'A', annee: 2025, ventes_cdf: 1000, ventes_verifiees_pct: 100 }]);
    expect(d.credits_anterieurs).toEqual([{ annee: 2024, statut: 'solde', retard_max_jours: 0 }]);
    expect(d.pieces_disponibles.agrement_verifie).toBe(false);
    expect(d._a_completer).toContain('cooperative.date_creation');
    expect(d._a_completer.some((x: string) => x.includes('taux_remboursement_interne_pct'))).toBe(false);
  });

  it('flags saisons and taux_remboursement_interne_pct as missing when there is no data yet', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative: 'Nouvelle Coop' }, Cooperatives));

    const req = { params: { id_cooperative: '5' } } as unknown as Request;
    const res = mockRes();
    await __controllersDossiersCredit.brouillonCooperative(req, res);

    const d = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(d.cooperative.taux_remboursement_interne_pct).toBeNull();
    expect(d._a_completer.some((x: string) => x.includes('saisons'))).toBe(true);
    expect(d._a_completer.some((x: string) => x.includes('taux_remboursement_interne_pct'))).toBe(true);
  });
});

describe('controller.dossierscredit.genererDossierMembre', () => {
  const completionValide = { demande: { montant_cdf: 500000, echeances: ['2026-06-01'] } };

  beforeEach(() => {
    ((Users as any).findOne as jest.Mock).mockReset();
    ((Hasmembers as any).findOne as jest.Mock).mockReset().mockResolvedValue(null);
    ((Parcelles as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Credits as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Historiquesmembersstocks as any).findAll as jest.Mock).mockReset().mockResolvedValue([
      row({ date_production: '2025-09-10', qte: 100, montant_cdf: 50000 }),
    ]);
    ((Configs as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_change: 2800 }, Configs));
    (genererDossier as jest.Mock).mockReset();
    ((DossiersCredit as any).create as jest.Mock).mockReset().mockResolvedValue({});
  });

  it('404s when the member does not exist (ne consulte pas Python)', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('refuse explicitement demo:true', async () => {
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide, demo: true } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('406 + champs_manquants quand la complétion est incomplète, sans appeler Python', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: {} } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.champs_manquants.some((x: string) => x.includes('demande.montant_cdf'))).toBe(true);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('rejette un format invalide avant toute génération', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    const req = { params: { id_membre: '1' }, body: { format: 'xml', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('appelle genererDossier (demo forcé à false) et renvoie son résultat quand le dossier complété est valide', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    (genererDossier as jest.Mock).mockResolvedValue({
      reference: 'DC-MBR-1', score: 71, classe: 'B', empreinte: 'AAAA',
      recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}',
    });
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(genererDossier).toHaveBeenCalledTimes(1);
    const donneesEnvoyees = (genererDossier as jest.Mock).mock.calls[0][0].donnees;
    expect(donneesEnvoyees.demo).toBe(false);
    expect(donneesEnvoyees.demande.montant_cdf).toBe(500000);
    expect(res.status).toHaveBeenCalledWith(200);
    expect((res.json as jest.Mock).mock.calls[0][0].data.empreinte).toBe('AAAA');
  });

  it('remplace la référence placeholder du brouillon (BROUILLON-MBR-...) par une référence finale propre', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    (genererDossier as jest.Mock).mockResolvedValue({ reference: 'ignoré-ici', score: 71, classe: 'B', empreinte: 'AAAA', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' });
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    const donneesEnvoyees = (genererDossier as jest.Mock).mock.calls[0][0].donnees;
    expect(donneesEnvoyees.reference).not.toMatch(/^BROUILLON-/);
    expect(donneesEnvoyees.reference).toMatch(/^DC-MBR-\d{4}-1$/);
  });

  it('transmet KIVUGREEN_RAPPORT_VERIFICATION_URL comme url_verification du dossier envoyé à Python (boucle le QR code)', async () => {
    const original = process.env.KIVUGREEN_RAPPORT_VERIFICATION_URL;
    process.env.KIVUGREEN_RAPPORT_VERIFICATION_URL = 'https://api.kivugreen.cd/api/credits/dossier/verifier';
    try {
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
      (genererDossier as jest.Mock).mockResolvedValue({ reference: 'X', score: 71, classe: 'B', empreinte: 'AAAA', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' });
      const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
      const res = mockRes();

      await __controllersDossiersCredit.genererDossierMembre(req, res);

      const donneesEnvoyees = (genererDossier as jest.Mock).mock.calls[0][0].donnees;
      expect(donneesEnvoyees.url_verification).toBe('https://api.kivugreen.cd/api/credits/dossier/verifier');
    } finally {
      process.env.KIVUGREEN_RAPPORT_VERIFICATION_URL = original;
    }
  });

  it('enregistre une trace de génération (DossiersCredit) à chaque génération réussie', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    (genererDossier as jest.Mock).mockResolvedValue({ reference: 'DC-MBR-2026-1', score: 71, classe: 'B', empreinte: 'AAAA', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' });
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide }, currentuser: { __id: 42 } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(DossiersCredit.create).toHaveBeenCalledWith(expect.objectContaining({
      reference: 'DC-MBR-2026-1', type: 'membre', id_membre: 1, empreinte: 'AAAA', genere_par: 42,
    }));
    // L'échec de la trace ne doit jamais faire échouer la réponse principale.
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('ne bloque pas la réponse si l\'enregistrement de la trace échoue', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    (genererDossier as jest.Mock).mockResolvedValue({ reference: 'DC-MBR-2026-1', score: 71, classe: 'B', empreinte: 'AAAA', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' });
    ((DossiersCredit as any).create as jest.Mock).mockRejectedValue(new Error('DB down'));
    const req = { params: { id_membre: '1' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('mappe une GenerationDossierError vers le statut HTTP correspondant', async () => {
    ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ annee_adhesion: 2019, statut_verification: 'verifie' }));
    (genererDossier as jest.Mock).mockRejectedValue(new GenerationDossierError('Échec Playwright', 'pdf_indisponible'));
    const req = { params: { id_membre: '1' }, body: { format: 'pdf', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierMembre(req, res);

    expect(res.status).toHaveBeenCalledWith(503);
  });
});

describe('controller.dossierscredit.genererDossierCooperative', () => {
  const completionValide = {
    demande: { montant_cdf: 50000000, echeances: ['2026-12-01'] },
    cooperative: { date_creation: '2015-01-01' },
  };

  beforeEach(() => {
    ((Cooperatives as any).findOne as jest.Mock).mockReset();
    ((Commandes as any).findAll as jest.Mock).mockReset().mockResolvedValue([
      row({ date: '2025-09-10', prix_total: 1000, state: 4 }, Commandes),
    ]);
    ((Credits as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Hasmembers as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Users as any).findAll as jest.Mock).mockReset().mockResolvedValue([]);
    ((Configs as any).findOne as jest.Mock).mockReset().mockResolvedValue(row({ taux_change: 2800 }, Configs));
    (genererDossier as jest.Mock).mockReset();
    ((DossiersCredit as any).create as jest.Mock).mockReset().mockResolvedValue({});
  });

  it('404s when the cooperative does not exist', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { id_cooperative: '5' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierCooperative(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('406 + champs_manquants quand la gouvernance (cooperative.date_creation) manque encore', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative: 'Coop X' }, Cooperatives));
    const req = {
      params: { id_cooperative: '5' },
      body: { format: 'json', completion: { demande: completionValide.demande } },
    } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierCooperative(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.champs_manquants.some((x: string) => x.includes('cooperative.date_creation'))).toBe(true);
    expect(genererDossier).not.toHaveBeenCalled();
  });

  it('appelle genererDossier quand le dossier coopérative complété est valide', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative: 'Coop X' }, Cooperatives));
    (genererDossier as jest.Mock).mockResolvedValue({
      reference: 'DC-COOP-1', score: 82, classe: 'A', empreinte: 'BBBB',
      recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}',
    });
    const req = { params: { id_cooperative: '5' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierCooperative(req, res);

    expect(genererDossier).toHaveBeenCalledTimes(1);
    const donneesEnvoyees = (genererDossier as jest.Mock).mock.calls[0][0].donnees;
    expect(donneesEnvoyees.cooperative.date_creation).toBe('2015-01-01');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('remplace la référence placeholder (BROUILLON-COOP-...) et trace la génération avec type=cooperative', async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative: 'Coop X' }, Cooperatives));
    (genererDossier as jest.Mock).mockResolvedValue({ reference: 'ignoré', score: 82, classe: 'A', empreinte: 'BBBB', recommandation: {}, format: 'json', encodage: 'utf8', contenu: '{}' });
    const req = { params: { id_cooperative: '5' }, body: { format: 'json', completion: completionValide } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.genererDossierCooperative(req, res);

    const donneesEnvoyees = (genererDossier as jest.Mock).mock.calls[0][0].donnees;
    expect(donneesEnvoyees.reference).toMatch(/^DC-COOP-\d{4}-5$/);
    expect(DossiersCredit.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'cooperative', id_cooperative: 5, empreinte: 'BBBB' }));
  });
});

describe('controller.dossierscredit.verifierDossier (endpoint public - voir exludedRoutes)', () => {
  beforeEach(() => {
    ((DossiersCredit as any).findOne as jest.Mock).mockReset();
  });

  it('{valide:false} (jamais 404) quand la paire référence+empreinte est inconnue', async () => {
    ((DossiersCredit as any).findOne as jest.Mock).mockResolvedValue(null);
    const req = { query: { ref: 'DC-MBR-2026-1', h: 'FAUX' } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.verifierDossier(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect((res.json as jest.Mock).mock.calls[0][0].data).toEqual({ valide: false });
  });

  it('{valide:true} + résumé minimal (jamais les données financières complètes) quand la paire correspond', async () => {
    ((DossiersCredit as any).findOne as jest.Mock).mockResolvedValue(row(
      { type: 'membre', score: 71, classe: 'B', createdAt: '2026-01-01' }, DossiersCredit as any,
    ));
    const req = { query: { ref: 'DC-MBR-2026-1', h: 'AAAA' } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.verifierDossier(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body).toEqual({ valide: true, type: 'membre', score: 71, classe: 'B', date_generation: '2026-01-01' });
  });

  it('406 quand ref ou h manque', async () => {
    const req = { query: { ref: 'DC-MBR-2026-1' } } as unknown as Request;
    const res = mockRes();

    await __controllersDossiersCredit.verifierDossier(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(DossiersCredit.findOne).not.toHaveBeenCalled();
  });
});
