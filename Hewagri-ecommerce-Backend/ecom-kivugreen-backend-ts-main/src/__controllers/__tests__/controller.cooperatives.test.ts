import { Request, Response } from 'express';

jest.mock('../../__services/service.encaissements', () => ({ ...jest.requireActual('../../__services/service.encaissements'), ventesDirectesValidees: jest.fn().mockResolvedValue([]) }));
jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

jest.mock('../../__models/model.cooperatives', () => {
  class Cooperatives {
    static findOne = jest.fn();
    static findAndCountAll = jest.fn();
    static create = jest.fn();
    static findByPk = jest.fn();
    static belongsToMany = jest.fn();
    static belongsTo = jest.fn();
    static scope = jest.fn(() => Cooperatives);
  }
  return { Cooperatives };
});
jest.mock('../../__models/model.users', () => {
  class Users { static belongsToMany = jest.fn(); static findAll = jest.fn().mockResolvedValue([]); }
  return { Users };
});
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findAll: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) } }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: {} }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: {} }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: { findAll: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) } }));
jest.mock('../../__models/model.credits', () => ({ Credits: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: { findAll: jest.fn().mockResolvedValue([]), belongsTo: jest.fn() } }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: { findAll: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) } }));
jest.mock('../../__models/model.dossierscredit', () => ({ DossiersCredit: { findOne: jest.fn().mockResolvedValue(null) } }));
jest.mock('../../__models/model.paiementsadhesion', () => ({ PaiementsAdhesion: { findAll: jest.fn().mockResolvedValue([]), create: jest.fn(), belongsTo: jest.fn() } }));
jest.mock('../../__models/model.produits', () => ({ Produits: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.hasproducts', () => ({ Hasproducts: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.unitemesures', () => ({ Unites: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.configs', () => ({ Configs: { findOne: jest.fn().mockResolvedValue({ toJSON: () => ({ taux_change: 2800, commission_price: 2.5, prix_carte_membre: 5000 }) }) } }));
jest.mock('../../__models/model.retributions', () => ({ Retributions: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.controlequalite', () => ({ ControleQualites: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__services/serives.all', () => ({ Services: { uploadfile: jest.fn().mockResolvedValue({ code: 200, data: { fullpath: 'as_docs/document-1.pdf' } }) } }));
jest.mock('../../__services/services.images', () => ({ ServiceImage: { onUploadImage: jest.fn() } }));
jest.mock('../../__helpers/helper.random', () => ({ randomLongNumber: jest.fn(() => '123456789012') }));
jest.mock('../../__helpers/helper.fillphone', () => ({ fillphone: jest.fn(({ phone }: any) => phone) }));
jest.mock('../../__helpers/helper.moment', () => ({ now: jest.fn(() => '2025-01-01') }));
jest.mock('../../__helpers/helper.all', () => {
  const actual = jest.requireActual('../../__helpers/helper.all');
  return { checkFileType: jest.fn(() => true), calcPriceAsSomme: actual.calcPriceAsSomme };
});
jest.mock('../../__helpers/helper.passwords', () => {
  const actual = jest.requireActual('../../__helpers/helper.passwords');
  return {
    ...actual,
    hashPWD: jest.fn(async ({ plaintext }: any) => `HASHED:${plaintext}`),
    comparePWD: jest.fn(async ({ plaintext, hashedtext }: any) => {
      if (hashedtext === `HASHED:${plaintext}`) return true;
      throw new Error('mismatch');
    }),
  };
});

jest.mock('../../__middlewares/middleware.cookies', () => ({
  Middleware: { onSignin: jest.fn((opts: any, cb: Function) => cb(undefined, 'FAKE-TOKEN')) },
  exludedRoutes: [],
}));

import { __controllerCooperatives } from '../controller.cooperatives';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Middleware } from '../../__middlewares/middleware.cookies';
import { Commandes } from '../../__models/model.commandes';
import { Credits } from '../../__models/model.credits';
import { DossiersCredit } from '../../__models/model.dossierscredit';
import { PaiementsAdhesion } from '../../__models/model.paiementsadhesion';
import { Retributions } from '../../__models/model.retributions';
import { ControleQualites } from '../../__models/model.controlequalite';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Users } from '../../__models/model.users';
import { Historiquesmembersstocks } from '../../__models/model.histories';
import { Services } from '../../__services/serives.all';
import { checkFileType } from '../../__helpers/helper.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function fakeCoop(overrides: Record<string, any>) {
  const coop: any = new (Cooperatives as any)();
  coop.update = jest.fn().mockResolvedValue(coop);
  coop.toJSON = () => ({ id: 1, cooperative: 'Coop Test', statut: 'en_attente', ...overrides });
  return coop;
}

beforeEach(() => {
  ((Cooperatives as any).findOne as jest.Mock).mockReset();
  ((Cooperatives as any).create as jest.Mock).mockReset();
});

const UN_MOBILE_MONEY_DOC = [{ operateur: 'Orange Money', numero: '+243800000000', nom_compte: 'Coop A' }];

describe('controller.cooperatives.demande (ecommerce/mobile POS -> toujours en_attente)', () => {
  // Toute demande joint désormais au moins un document légal (voir
  // validerDocumentLegalCreation) - ajouté ici par défaut si le test ne
  // précise rien, pour garder chaque test centré sur sa propre règle.
  const DOC_LEGAL = { mimetype: 'application/pdf', name: 'statuts.pdf' };
  const demander = (req: any, res: any) => {
    req.body = req.body || {};
    if (!('document_categorie' in req.body)) req.body.document_categorie = 'statuts';
    if (!req.files || !('document' in req.files)) req.files = { ...(req.files || {}), document: DOC_LEGAL };
    return __controllerCooperatives.demande(req, res);
  };

  it('refuse une demande sans aucun document légal joint', async () => {
    const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY_DOC }, files: { document: undefined } } as unknown as Request;
    const res = mockRes();
    await demander(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it("refuse un type de document légal inconnu ou un fichier qui n'est ni PDF ni image", async () => {
    for (const [cat, mime] of [['facture', 'application/pdf'], ['statuts', 'application/zip']]) {
      const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY_DOC, document_categorie: cat }, files: { document: { mimetype: mime } } } as unknown as Request;
      const res = mockRes();
      await demander(req, res);
      expect(res.status).toHaveBeenCalledWith(406);
    }
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('refuse une SCOOPS déclarant moins de 5 membres', async () => {
    const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY_DOC, isformel: '1', forme_juridique: 'scoops', nombre_membres_declares: '3' } } as unknown as Request;
    const res = mockRes();
    await demander(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('enregistre le document légal (obligatoire pour la forme choisie) dans documents', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY_DOC, isformel: '1', forme_juridique: 'scoops', nombre_membres_declares: '12', document_categorie: 'pv_ag_constitutive' }, files: { document: { mimetype: 'image/jpeg' } } } as unknown as Request;
    const res = mockRes();
    await demander(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.documents).toEqual([expect.objectContaining({ categorie: 'pv_ag_constitutive', type: 'obligatoire', fichier: 'as_docs/document-1.pdf' })]);
  });

  it('rejette une demande sans cooperative/phone/adresse', async () => {
    const req = { body: { phone: '+243800000000' }, currentuser: { __id: 7 } } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('rejette un pin qui ne fait pas 4 chiffres', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', pin: '12' },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  const UN_MOBILE_MONEY = [{ operateur: 'Orange Money', numero: '+243800000000', nom_compte: 'Coop A' }];

  it('rejette une demande sans mobile_money (au moins 1 obligatoire)', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma' },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('rejette plus de 4 entrées mobile_money', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: Array(5).fill(UN_MOBILE_MONEY[0]) },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette un opérateur mobile money invalide', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: [{ operateur: 'PayPal', numero: '123', nom_compte: 'X' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette plus de 4 comptes bancaires', async () => {
    const req = {
      body: {
        cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY,
        comptes_bancaires: Array(5).fill({ nom_compte: 'X', numero_compte: '001', banque: 'Equity' }),
      },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it("refuse une 2e demande en attente pour le même téléphone (route publique)", async () => {
    ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue({ id: 9 });
    const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY } } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('sans jeton : crée la demande en_attente et ne renvoie jamais pin_hash', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente', num_enregistrement: '123456789012', pin_hash: 'HASHED:4826' }));
    const req = { body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, pin: '4826' } } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.statut).toBe('en_attente');
    expect(payload.demande_par).toBeUndefined();
    const body = JSON.stringify((res.json as jest.Mock).mock.calls[0][0]);
    expect(body).not.toMatch(/pin_hash|HASHED/);
    expect(body).toMatch(/123456789012/);
  });

  it('accepte 0 compte bancaire (facultatif)', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.comptes_bancaires).toEqual([]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('crée toujours la coopérative avec statut en_attente et demande_par, jamais active directement', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: {
        cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', pin: '1234', nombre_membres_declares: '25',
        mobile_money: UN_MOBILE_MONEY,
        comptes_bancaires: [{ nom_compte: 'Coop A', numero_compte: '00123', banque: 'Equity BCDC' }],
        comite_gestion: [{ nom: 'Jean K.', role: 'Président/Coordonnateur' }, { nom: 'Alice M.', role: 'Autre', autre_role: 'Animatrice' }],
        cultures_cultivees: ['Manioc', 'Maïs'],
        a_parcelles_communautaires: true,
        parcelles_communautaires: [{ code_parcelle: 'Champ communautaire 1', superficie_ha: 3.5 }],
      },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.statut).toBe('en_attente');
    expect(payload.demande_par).toBe(7);
    expect(payload.pin_hash).toBe('HASHED:1234');
    expect(payload.nombre_membres_declares).toBe(25);
    expect(payload.mobile_money).toEqual(UN_MOBILE_MONEY);
    expect(payload.comptes_bancaires).toHaveLength(1);
    expect(payload.comite_gestion).toHaveLength(2);
    expect(payload.cultures_cultivees).toEqual(['Manioc', 'Maïs']);
    expect(payload.a_parcelles_communautaires).toBe(true);
    expect(payload.parcelles_communautaires).toHaveLength(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('rejette un membre du comité avec un rôle invalide', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, comite_gestion: [{ nom: 'X', role: 'Chef suprême' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it("rejette le rôle 'Autre' sans autre_role précisé", async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, comite_gestion: [{ nom: 'X', role: 'Autre' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette une culture vide dans cultures_cultivees', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, cultures_cultivees: ['Manioc', '  '] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette a_parcelles_communautaires=true sans aucune parcelle fournie', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: true, parcelles_communautaires: [] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette une parcelle communautaire sans superficie numérique', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: true, parcelles_communautaires: [{ code_parcelle: 'Champ 1' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('accepte a_parcelles_communautaires=false sans parcelle', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: false },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.a_parcelles_communautaires).toBe(false);
    expect(payload.parcelles_communautaires).toEqual([]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('accepte une demande SANS logo (champ facultatif ici, contrairement à add())', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.logo).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('upload le logo quand il est fourni et le persiste', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const ServiceImageMock = require('../../__services/services.images').ServiceImage;
    (ServiceImageMock.onUploadImage as jest.Mock).mockImplementationOnce(({ callBack }: any) =>
      callBack(undefined, { code: 200, data: { fullpath: 'as_image/logo-1.png' } })
    );
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY },
      files: { logo: { mimetype: 'image/png' } },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.logo).toBe('as_image/logo-1.png');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('406 si le logo fourni n\'est pas une image valide', async () => {
    (checkFileType as jest.Mock).mockReturnValueOnce(false); // checkFileType est mocké true par défaut dans ce fichier (voir add())
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY },
      files: { logo: [{ mimetype: 'application/pdf' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await demander(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });
});

describe('controller.cooperatives.updateLogo (requireManagementRole + ownCooperativeParam sur la route)', () => {
  it('ce champ fichier est requis : logo', async () => {
    const req = { params: { idcooperative: '5' }, files: {}, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.updateLogo(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '5' }, files: { logo: [{ mimetype: 'image/png' }] }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.updateLogo(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('met à jour le logo après upload', async () => {
    const coop = fakeCoop({});
    (coop as any).update = jest.fn().mockResolvedValue(coop);
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const ServiceImageMock = require('../../__services/services.images').ServiceImage;
    (ServiceImageMock.onUploadImage as jest.Mock).mockImplementationOnce(({ callBack }: any) =>
      callBack(undefined, { code: 200, data: { fullpath: 'as_image/logo-2.png' } })
    );
    const req = { params: { idcooperative: '5' }, files: { logo: [{ mimetype: 'image/png' }] }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.updateLogo(req, res);

    expect((coop as any).update).toHaveBeenCalledWith({ logo: 'as_image/logo-2.png' });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.valider (réservé au super_admin via superAdminOnly sur la route)', () => {
  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.valider(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('406 si déjà active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'active' }));
    const req = { params: { idcooperative: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.valider(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('passe le statut à active et efface motif_rejet', async () => {
    const coop = fakeCoop({ statut: 'en_attente' });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.valider(req, res);

    expect(coop.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'active', motif_rejet: null }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.posAccess (accès direct POS mobile, réservé au super_admin via superAdminOnly sur la route)', () => {
  beforeEach(() => {
    (Middleware.onSignin as jest.Mock).mockClear();
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' }, currentuser: { __id: 1, roles: [1] } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.posAccess(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('406 si la coopérative n\'est pas active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = { params: { idcooperative: '1' }, currentuser: { __id: 1, roles: [1] } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.posAccess(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(Middleware.onSignin).not.toHaveBeenCalled();
  });

  it('génère un token scopé sur la coopérative (rôle manager, id_cooperative) et une URL POS', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'active', id: 5, id_responsable: 42, cooperative: 'Coop Active' }));
    const req = { params: { idcooperative: '5' }, currentuser: { __id: 1, roles: [1] } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.posAccess(req, res);

    const signedData = (Middleware.onSignin as jest.Mock).mock.calls[0][0].data;
    expect(signedData).toEqual(expect.objectContaining({ id_cooperative: 5, roles: [3], __id: 42 }));
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.token).toBe('FAKE-TOKEN');
    expect(body.data.url).toContain('pos_access_token=FAKE-TOKEN');
    expect(body.data.url).toContain('id_cooperative=5');
  });
});

describe('controller.cooperatives.rejeter (réservé au super_admin)', () => {
  it('passe le statut à rejetee avec le motif fourni', async () => {
    const coop = fakeCoop({ statut: 'en_attente' });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: { motif_rejet: 'Dossier incomplet' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.rejeter(req, res);

    expect(coop.update).toHaveBeenCalledWith({ statut: 'rejetee', motif_rejet: 'Dossier incomplet' });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.desactiver (réservé au super_admin)', () => {
  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.desactiver(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('406 si la coopérative n\'est pas active (ex. déjà en_attente ou inactive)', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.desactiver(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('passe le statut à inactive', async () => {
    const coop = fakeCoop({ statut: 'active' });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.desactiver(req, res);

    expect(coop.update).toHaveBeenCalledWith({ statut: 'inactive' });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.valider (réactivation depuis inactive ou rejetee)', () => {
  it('réactive une coopérative inactive', async () => {
    const coop = fakeCoop({ statut: 'inactive' });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.valider(req, res);

    expect(coop.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'active' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.verifierPin (authentification/accès coopérative - route publique)', () => {
  it('406 si le pin ne fait pas 4 chiffres', async () => {
    const req = { body: { id_cooperative: 1, pin: 'abcd' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.verifierPin(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('valide:false si la coopérative n\'a pas de pin_hash', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'active', pin_hash: null }));
    const req = { body: { id_cooperative: 1, pin: '1234' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.verifierPin(req, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { valide: false } }));
  });

  it('valide:false si la coopérative n\'est pas active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'en_attente', pin_hash: 'HASHED:1234' }));
    const req = { body: { id_cooperative: 1, pin: '1234' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.verifierPin(req, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { valide: false } }));
  });

  it('valide:true si le pin correspond et la coopérative est active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'active', pin_hash: 'HASHED:1234' }));
    const req = { body: { id_cooperative: 1, pin: '1234' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.verifierPin(req, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ valide: true }) }));
  });

  it('valide:false si le pin ne correspond pas', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ statut: 'active', pin_hash: 'HASHED:9999' }));
    const req = { body: { id_cooperative: 1, pin: '1234' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.verifierPin(req, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { valide: false } }));
  });
});

describe('controller.cooperatives.update (bug fixé: les params étaient (res, req) au lieu de (req, res))', () => {
  it('404 si introuvable au lieu de planter', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '1' }, body: { cooperative: 'X' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('406 si idcooperative manquant', async () => {
    const req = { params: {}, body: { cooperative: 'X' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).findOne).not.toHaveBeenCalled();
  });

  it('406 si le body contient un pin invalide', async () => {
    const req = { params: { idcooperative: '1' }, body: { pin: '12345' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('met à jour et hash le nouveau pin', async () => {
    const coop = fakeCoop({});
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: { cooperative: 'Coop A', pin: '4321' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);
    await new Promise(process.nextTick);

    expect(coop.update).toHaveBeenCalledWith(expect.objectContaining({ pin_hash: 'HASHED:4321' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('configure les frais d\'adhésion et le taux de commission (super_admin)', async () => {
    const coop = fakeCoop({});
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = {
      params: { idcooperative: '1' },
      body: { frais_adhesion_montant: '5000', frais_adhesion_periodicite: 'annuelle', frais_adhesion_periode_actuelle: '2026', taux_commission_vente: '12.5' },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);
    await new Promise(process.nextTick);

    expect(coop.update).toHaveBeenCalledWith(expect.objectContaining({
      frais_adhesion_montant: 5000,
      frais_adhesion_periodicite: 'annuelle',
      frais_adhesion_periode_actuelle: '2026',
      taux_commission_vente: 12.5,
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('rejette un frais_adhesion_montant négatif', async () => {
    const req = { params: { idcooperative: '1' }, body: { frais_adhesion_montant: '-10' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).findOne).not.toHaveBeenCalled();
  });

  it('rejette une périodicité invalide', async () => {
    const req = { params: { idcooperative: '1' }, body: { frais_adhesion_periodicite: 'hebdomadaire' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette un taux_commission_vente hors de [0,100]', async () => {
    const req = { params: { idcooperative: '1' }, body: { taux_commission_vente: '150' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette une période datée début > fin', async () => {
    const req = { params: { idcooperative: '1' }, body: { frais_adhesion_periode_debut: '2026-06-01', frais_adhesion_periode_fin: '2026-01-01' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.cooperatives.payerAdhesion (responsable de gestion, requireManagementRole + ownCooperativeParam)', () => {
  it('rejette sans id_membre ni montant', async () => {
    const req = { params: { idcooperative: '1' }, body: {}, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette un montant <= 0', async () => {
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 0 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' }, body: { id_membre: 10, montant: 5000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("rejette si aucune période active n'est configurée et qu'aucune `periode` n'est fournie", async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: undefined }));
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 5000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it("404 si le membre n'appartient pas à cette coopérative", async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026' }));
    (Hasmembers as any).findAll.mockResolvedValueOnce([]);
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue(null);
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 5000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('enregistre le paiement pour la période active de la coopérative', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026' }));
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue({ id: 1, TblEcomUserId: 10, TblEcomCooperativeId: 1 });
    (PaiementsAdhesion as any).create.mockResolvedValue({ id: 1, periode: '2026', montant: 5000 });
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 5000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect((PaiementsAdhesion as any).create).toHaveBeenCalledWith(expect.objectContaining({
      TblEcomCooperativeId: 1, TblEcomUserId: 10, montant: 5000, periode: '2026', createdby: 2,
    }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('utilise la `periode` explicite fournie plutôt que la période active de la coopérative', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026' }));
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue({ id: 1, TblEcomUserId: 10, TblEcomCooperativeId: 1 });
    (PaiementsAdhesion as any).create.mockResolvedValue({ id: 1 });
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 5000, periode: '2026-A' }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect((PaiementsAdhesion as any).create).toHaveBeenCalledWith(expect.objectContaining({ periode: '2026-A' }));
  });

  it('rejette un paiement si le membre est déjà à jour pour la période (unicité)', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026', frais_adhesion_montant: 5000 }));
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue({ id: 1, TblEcomUserId: 10, TblEcomCooperativeId: 1 });
    (PaiementsAdhesion as any).findAll.mockResolvedValue([{ toJSON: () => ({ TblEcomUserId: 10, montant: 5000 }) }]);
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 1000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect((PaiementsAdhesion as any).create).not.toHaveBeenCalled();
  });

  it('rejette un paiement qui dépasserait le solde restant dû', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026', frais_adhesion_montant: 5000 }));
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue({ id: 1, TblEcomUserId: 10, TblEcomCooperativeId: 1 });
    (PaiementsAdhesion as any).findAll.mockResolvedValue([{ toJSON: () => ({ TblEcomUserId: 10, montant: 3000 }) }]); // solde restant 2000
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 3000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((PaiementsAdhesion as any).create).not.toHaveBeenCalled();
  });

  it('accepte un paiement partiel qui ne dépasse pas le solde restant dû', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026', frais_adhesion_montant: 5000 }));
    (Hasmembers as any).findOne = jest.fn().mockResolvedValue({ id: 1, TblEcomUserId: 10, TblEcomCooperativeId: 1 });
    (PaiementsAdhesion as any).findAll.mockResolvedValue([{ toJSON: () => ({ TblEcomUserId: 10, montant: 3000 }) }]); // solde restant 2000
    (PaiementsAdhesion as any).create.mockResolvedValue({ id: 2 });
    const req = { params: { idcooperative: '1' }, body: { id_membre: 10, montant: 2000 }, currentuser: { __id: 2 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.payerAdhesion(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect((PaiementsAdhesion as any).create).toHaveBeenCalledWith(expect.objectContaining({ montant: 2000 }));
  });
});

describe('controller.cooperatives.getonebyid (taux_digitalisation_membres)', () => {
  // Les membres viennent de Hasmembers + Users (pas de l'include, résolu sur
  // l'association « responsable »).
  const membres = (rows: any[]) => {
    (Hasmembers.findAll as jest.Mock).mockReset().mockResolvedValue(rows.map((r) => ({ toJSON: () => ({ TblEcomUserId: r.id }) })));
    (Users as any).findAll.mockReset().mockResolvedValue(rows.map((r) => ({ toJSON: () => r })));
  };
  afterEach(() => {
    (Hasmembers.findAll as jest.Mock).mockReset().mockResolvedValue([]);
    (Users as any).findAll.mockReset().mockResolvedValue([]);
  });
  it('null si nombre_membres_declares non renseigné', async () => {
    membres([{ id: 1 }, { id: 2 }]);
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: null }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      // Sans effectif déclaré, le ratio (60 pts) est null/0, mais le score
      // global n'est plus null - les 4 pts "parcelles" (non applicable, donc
      // trivialement satisfait) sont comptés (voir helper.digitalisation.ts).
      data: expect.objectContaining({
        membres_digitalises: 2,
        taux_digitalisation_membres: 4,
        digitalisation: expect.objectContaining({ ratio_membres_pct: null, score_membres: 0 }),
      }),
    }));
  });

  it("vue publique : localisation et ancienneté pour l'aperçu, jamais les membres", async () => {
    membres([{ id: 1 }]);
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({
      date_creation: '2015-03-01', createdAt: '2024-01-10T00:00:00Z', centre_collecte_ville: 'Beni',
      __tbl_ecom_province: { province: 'Nord-Kivu' }, __tbl_ecom_territoire: { territoire: 'Beni' }, phone: '+243800000000',
    }));
    const res = mockRes();
    await __controllerCooperatives.getonebyid({ params: { idcooperative: '1' } } as unknown as Request, res, (() => {}) as any);
    await new Promise(process.nextTick);
    const data = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(data).toMatchObject({ date_creation: '2015-03-01', inscrite_le: '2024-01-10T00:00:00Z', localisation: { province: 'Nord-Kivu', territoire: 'Beni', ville: 'Beni' } });
    expect(data.phone).toBeUndefined();
    expect(data.__tbl_ecom_users).toBeUndefined();
  });

  it('expose statistiques_telephone (membres avec/sans téléphone personnel)', async () => {
    membres([{ id: 1, a_telephone: true }, { id: 2, a_telephone: false }]);
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: 2 }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        statistiques_telephone: expect.objectContaining({ total: 2, avec_telephone: 1, sans_telephone: 1, pourcentage_sans_telephone: 50 }),
      }),
    }));
  });

  it('calcule le ratio membres digitalisés / effectif déclaré (pondéré à 60 pts)', async () => {
    membres([{ id: 1 }, { id: 2 }, { id: 3 }]);
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: 10 }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      // 3/10 = 30% -> 18 pts (60 * 0.3) + 4 pts "parcelles" triviales = 22.
      data: expect.objectContaining({
        membres_digitalises: 3,
        taux_digitalisation_membres: 22,
        digitalisation: expect.objectContaining({ ratio_membres_pct: 30, score_membres: 18 }),
      }),
    }));
  });

  it("expose l'indice de formalisation (statut, forme juridique, documents, RIB)", async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({
      isformel: true,
      forme_juridique: 'societe',
      documents: [{ categorie: 'statuts', fichier: 'a.pdf', statut: 'valide' }, { categorie: 'rccm', fichier: 'b.pdf', statut: 'valide' }],
      comptes_bancaires: [{ banque: 'Equity' }],
    }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    // 30 (statut+forme) + 15 (2/4 obligatoires * 30) + 15 (RIB) = 60.
    expect(body.formalisation.score_total).toBe(60);
    expect(body.formalisation.palier).toBe('Partiellement formalisé');
    expect(body.formalisation.documents_obligatoires).toHaveLength(4);
  });

  it('ne compte pas dans l\'indice les pièces en attente, sans statut ou rejetées', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({
      isformel: true,
      forme_juridique: 'societe',
      documents: [
        { categorie: 'statuts', fichier: 'a.pdf' },
        { categorie: 'rccm', fichier: 'b.pdf', statut: 'en_attente' },
        { categorie: 'id_nat', fichier: 'c.pdf', statut: 'rejete' },
      ],
      comptes_bancaires: [{ banque: 'Equity' }],
    }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.formalisation.score_documents).toBe(0);
    expect(body.formalisation.score_total).toBe(45);
  });
});

describe('controller.cooperatives.dashboard (mini-dashboard, réservé au super_admin via superAdminOnly sur la route)', () => {
  beforeEach(() => {
    (Commandes as any).findAll.mockReset().mockResolvedValue([]);
    (Credits as any).findAll.mockReset().mockResolvedValue([]);
    (DossiersCredit as any).findOne.mockReset().mockResolvedValue(null);
    (PaiementsAdhesion as any).findAll.mockReset().mockResolvedValue([]);
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('agrège profil, digitalisation, KPIs et activités récentes', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: 10, __tbl_ecom_users: undefined }));
    (Commandes as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, state: 3, prix_total: 100, currency: 'USD', createdAt: '2025-02-01' }) },
    ]);
    (Credits as any).findAll
      .mockResolvedValueOnce([]) // cooperative
      .mockResolvedValueOnce([{ toJSON: () => ({ id: 2, statut_remboursement: 'solde', montant: 50, currency: 'USD', createdAt: '2025-01-01' }) }]); // membre
    (DossiersCredit as any).findOne.mockResolvedValue({ toJSON: () => ({ reference: 'DC-COOP-2025-1', score: 71, classe: 'B', createdAt: '2025-03-01' }) });

    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    // 0 pt membres (0 enregistré/10 déclarés) + 4 pts "parcelles" triviales
    // (complétude) + 10 pts (1 des 2 critères d'activité - la commande mockée
    // ci-dessus, aucun approvisionnement) = 14.
    expect(body.profil.taux_digitalisation_membres).toBe(14);
    expect(body.kpis.ventes).toEqual({
      count: 1,
      valorisation: { USD: 100 },
      commission_cooperative: { USD: 0 },
      net_producteurs: { USD: 0 },
    });
    expect(body.kpis.credits.membre.taux_remboursement_interne_pct).toBe(100);
    expect(body.dossier_credit).toEqual(expect.objectContaining({ reference: 'DC-COOP-2025-1', score: 71, classe: 'B' }));
    expect(body.activites_recentes[0].type).toBe('dossier_credit'); // le plus récent (2025-03-01)
    expect(body.activites_recentes).toHaveLength(3);
  });

  it('convertit en francs un crédit en USD dans la trésorerie', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockResolvedValue([]);
    (Credits as any).findAll.mockImplementation(async ({ where }: any) => where.type_credit === 'cooperative' ? [{ toJSON: () => ({ id: 1, montant: 100, currency: 'USD', status: 1, statut_remboursement: 'en_cours', campagne: 'A', annee: 2026 }) }] : []);
    const res = mockRes();
    await __controllerCooperatives.dashboard({ params: { idcooperative: '1' }, query: {} } as unknown as Request, res);
    const data = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(data.cashflow_bancable.total_decaissements_cdf).toBe(280000);
    expect(data.cashflow.total_decaissements_cdf).toBe(280000);
    (Credits as any).findAll.mockResolvedValue([]);
  });

  it('signale un crédit en défaut sans le mettre dans la trésorerie', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockResolvedValue([]);
    (Credits as any).findAll.mockImplementation(async ({ where }: any) => where.type_credit === 'cooperative' ? [{ toJSON: () => ({ id: 1, montant: 31550000, currency: 'CDF', status: 1, statut_remboursement: 'defaut' }) }] : []);
    const res = mockRes();
    await __controllerCooperatives.dashboard({ params: { idcooperative: '1' }, query: {} } as unknown as Request, res);
    const cf = (res.json as jest.Mock).mock.calls[0][0].data.cashflow_bancable;
    expect(cf.defaut).toMatchObject({ nombre: 1, montant_cdf: 31550000 });
    expect(cf.total_decaissements_cdf).toBe(0);
    (Credits as any).findAll.mockResolvedValue([]);
  });

  it('compte les ventes livrées comme les ventes payées, dans les ventes et dans la trésorerie', async () => {
    const lire = async (states: number[]) => {
      (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
      (Commandes as any).findAll.mockResolvedValue(states.map((state, i) => ({ toJSON: () => ({ id: i, state, prix_total: 100, montant_net_cooperative: 90, montant_commission_cooperative: 10, montant_net_producteur: 80, currency: 'CDF', createdAt: new Date().toISOString() }) })));
      const res = mockRes();
      await __controllerCooperatives.dashboard({ params: { idcooperative: '1' }, query: {} } as unknown as Request, res);
      return (res.json as jest.Mock).mock.calls[0][0].data;
    };
    const livree = await lire([3, 4, 0, 1, 2]), payees = await lire([3, 3]);
    expect(livree.kpis.ventes).toEqual({ count: 2, valorisation: { CDF: 200 }, commission_cooperative: { CDF: 20 }, net_producteurs: { CDF: 160 } });
    expect(livree.cashflow).toEqual(payees.cashflow);
    expect(livree.cashflow_bancable).toEqual(payees.cashflow_bancable);
  });

  it('erreur 500 propre si une requête échoue', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockRejectedValue(new Error('DB down'));
    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('calcule membres à jour/en attente et le total encaissé pour la période active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026' }));
    (Hasmembers as any).findAll.mockResolvedValueOnce([
      { toJSON: () => ({ TblEcomUserId: 10 }) },
      { toJSON: () => ({ TblEcomUserId: 20 }) },
      { toJSON: () => ({ TblEcomUserId: 30 }) },
    ]);
    (PaiementsAdhesion as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, TblEcomUserId: 10, periode: '2026', montant: 5000, createdAt: '2026-01-05' }) },
      { toJSON: () => ({ id: 2, TblEcomUserId: 20, periode: '2025', montant: 4500, createdAt: '2025-01-05' }) }, // ancienne période, ne compte pas
    ]);

    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.kpis.adhesions).toEqual({
      periode_actuelle: '2026',
      total_membres: 3,
      membres_a_jour: 1,
      membres_en_attente: 2,
      total_encaisse_periode: 5000,
    });
  });

  it("n'attribue aucun membre 'à jour' quand aucune période active n'est configurée", async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: undefined }));
    (Hasmembers as any).findAll.mockResolvedValueOnce([{ toJSON: () => ({ TblEcomUserId: 10 }) }]);
    (PaiementsAdhesion as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, TblEcomUserId: 10, periode: '2025', montant: 1000, createdAt: '2025-01-05' }) },
    ]);

    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.kpis.adhesions.periode_actuelle).toBeNull();
    expect(body.kpis.adhesions.membres_a_jour).toBe(0);
    expect(body.kpis.adhesions.membres_en_attente).toBe(1);
  });

  it('agrège la commission coopérative et le net producteur snapshotés sur les commandes payées', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, state: 3, prix_total: 1000, currency: 'CDF', createdAt: '2026-01-01', taux_commission_applique: 10, montant_commission_cooperative: 100, montant_net_producteur: 900 }) },
      { toJSON: () => ({ id: 2, state: 3, prix_total: 500, currency: 'CDF', createdAt: '2026-01-02', taux_commission_applique: 10, montant_commission_cooperative: 50, montant_net_producteur: 450 }) },
      { toJSON: () => ({ id: 3, state: 3, prix_total: 200, currency: 'CDF', createdAt: '2020-01-01' }) }, // antérieure au snapshot - compte pour 0
    ]);

    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.kpis.ventes.commission_cooperative).toEqual({ CDF: 150 });
    expect(body.kpis.ventes.net_producteurs).toEqual({ CDF: 1350 });
  });

  it('expose le cash flow coopérative (ventes nettes + adhésions - rétributions - pénalités - échéances crédits)', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, state: 3, prix_total: 1000, currency: 'CDF', createdAt: '2026-03-01', montant_net_cooperative: 900 }) },
    ]);
    (PaiementsAdhesion as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, TblEcomUserId: 10, periode: '2026', montant: 200, createdAt: '2026-03-02' }) },
    ]);
    (Retributions.findAll as jest.Mock).mockResolvedValue([
      { toJSON: () => ({ montant: 300, createdAt: '2026-03-03' }) },
    ]);
    (ControleQualites.findAll as jest.Mock).mockResolvedValue([
      { toJSON: () => ({ penalite_montant: 50, createdAt: '2026-03-04' }) },
    ]);
    (Credits as any).findAll
      .mockResolvedValueOnce([{ toJSON: () => ({ id: 9, status: 1, statut_remboursement: 'en_cours', montant: 150, campagne: 'C', annee: 2026, createdAt: '2026-03-05' }) }]) // cooperative
      .mockResolvedValueOnce([]); // membre

    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    // Encaissements : 900 (ventes nettes) + 200 (adhésions) = 1100.
    // Décaissements : 300 (rétributions) + 50 (pénalités) + 150 (échéance) = 500.
    expect(body.cashflow.total_encaissements_cdf).toBe(1100);
    expect(body.cashflow.total_decaissements_cdf).toBe(500);
    expect(body.cashflow.cash_flow_net_cdf).toBe(600);
    // Cash Flow BANCABLE (helper.cashflowbancable.ts) - DISTINCT de `cashflow`
    // ci-dessus : mêmes montants mais décaissements détaillés par nature.
    expect(body.cashflow_bancable.par_saison[0].decaissements_detail_cdf['Rétributions versées aux membres']).toBe(300);
    expect(body.cashflow_bancable.par_saison[0].decaissements_detail_cdf['Pénalités qualité/quantité']).toBe(50);
    expect(body.cashflow_bancable.cash_flow_net_cumule_cdf).toBe(600);
  });
});

describe('controller.cooperatives.add - validation des moyens de paiement (super_admin, création directe)', () => {
  const reqAvecFichiers = (body: Record<string, any>) => ({
    body,
    files: { logo: [{ mimetype: 'image/png' }] },
    currentuser: { __id: 1 },
  } as unknown as Request);

  it('rejette sans mobile_money avant même de traiter les fichiers', async () => {
    const res = mockRes();
    await __controllerCooperatives.add(reqAvecFichiers({ isformel: '0' }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('rejette un mobile_money mal formé (JSON invalide, multipart)', async () => {
    const res = mockRes();
    await __controllerCooperatives.add(reqAvecFichiers({ isformel: '0', mobile_money: 'pas-du-json' }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('accepte un mobile_money JSON-stringifié valide (forme multipart réelle)', async () => {
    const res = mockRes();
    const mobileMoneyJson = JSON.stringify([{ operateur: 'M-Pesa', numero: '+243810000000', nom_compte: 'Coop B' }]);
    await __controllerCooperatives.add(reqAvecFichiers({ isformel: '0', id_category: '1', id_responsable: '1', id_adjoint: '1', id_territoire: '1', id_province: '1', mobile_money: mobileMoneyJson }), res, (() => {}) as any);

    // Dépasse la validation moyens de paiement - atteint le flux d'upload
    // (mocké sans résolution), donc pas de 406.
    expect(res.status).not.toHaveBeenCalledWith(406);
  });

  it('rejette une coopérative formelle sans forme juridique', async () => {
    const res = mockRes();
    const mobileMoneyJson = JSON.stringify([{ operateur: 'M-Pesa', numero: '+243810000000', nom_compte: 'Coop B' }]);
    await __controllerCooperatives.add(reqAvecFichiers({ isformel: '1', mobile_money: mobileMoneyJson }), res, (() => {}) as any);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('accepte une coopérative formelle avec une forme juridique valide (fichier justificatif fourni)', async () => {
    const res = mockRes();
    const mobileMoneyJson = JSON.stringify([{ operateur: 'M-Pesa', numero: '+243810000000', nom_compte: 'Coop B' }]);
    const req = reqAvecFichiers({ isformel: '1', forme_juridique: 'gie', mobile_money: mobileMoneyJson });
    (req.files as any).file = [{ mimetype: 'application/pdf' }];
    (Services as any).uploadfile.mockResolvedValue({ code: 200, data: { filename: 'statuts.pdf', fullpath: 'as_docs/statuts.pdf' } });
    await __controllerCooperatives.add(req, res, (() => {}) as any);

    expect(res.status).not.toHaveBeenCalledWith(406);
  });
});

describe('controller.cooperatives.update (statut formel/forme juridique)', () => {
  it('rejette isformel=true sans forme_juridique', async () => {
    const req = { params: { idcooperative: '1' }, body: { isformel: true } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).findOne).not.toHaveBeenCalled();
  });

  it('accepte isformel=true avec une forme_juridique valide', async () => {
    const coop = fakeCoop({});
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: { isformel: true, forme_juridique: 'societe' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);
    await new Promise(process.nextTick);

    expect(coop.update).toHaveBeenCalledWith(expect.objectContaining({ isformel: true, forme_juridique: 'societe' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("ne re-valide pas forme_juridique si isformel n'est pas inclus dans cette requête", async () => {
    const coop = fakeCoop({});
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    const req = { params: { idcooperative: '1' }, body: { adresse: 'Nouvelle adresse' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.update(req, res);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.cooperatives.ajouterDocument (ajout progressif, requireManagementRole + ownCooperativeParam)', () => {
  function reqAvecFichier(body: Record<string, any>, files: any = { fichier: {} }) {
    return { params: { idcooperative: '1' }, body, files, currentuser: { __id: 2 } } as unknown as Request;
  }

  it('rejette une categorie manquante', async () => {
    const res = mockRes();
    await __controllerCooperatives.ajouterDocument(reqAvecFichier({ type: 'obligatoire' }), res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const res = mockRes();
    await __controllerCooperatives.ajouterDocument(reqAvecFichier({ categorie: 'statuts' }), res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('ajoute le document à la liste existante (ajout progressif, un à la fois)', async () => {
    const coop = fakeCoop({ documents: [{ categorie: 'statuts', fichier: 'old.pdf' }] });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    (Services as any).uploadfile.mockResolvedValue({ code: 200, data: { filename: 'rccm.pdf', fullpath: 'as_docs/rccm.pdf' } });
    const res = mockRes();

    await __controllerCooperatives.ajouterDocument(reqAvecFichier({ categorie: 'rccm', type: 'obligatoire' }), res);

    expect(coop.update).toHaveBeenCalledWith({
      documents: [
        { categorie: 'statuts', fichier: 'old.pdf' },
        expect.objectContaining({ categorie: 'rccm', type: 'obligatoire', fichier: 'as_docs/rccm.pdf' }),
      ],
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("renvoie une erreur propre si l'upload échoue", async () => {
    const coop = fakeCoop({ documents: [] });
    (Cooperatives as any).findOne.mockResolvedValue(coop);
    (Services as any).uploadfile.mockResolvedValue({ code: 500 });
    const res = mockRes();

    await __controllerCooperatives.ajouterDocument(reqAvecFichier({ categorie: 'statuts' }), res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect(coop.update).not.toHaveBeenCalled();
  });
});

describe('controller.cooperatives.syntheseFinanciere (POS - adhésions + commissions, lecture seule)', () => {
  beforeEach(() => {
    (Hasmembers as any).findAll.mockReset().mockResolvedValue([]);
    (PaiementsAdhesion as any).findAll.mockReset().mockResolvedValue([]);
    (Historiquesmembersstocks as any).findAll.mockReset().mockResolvedValue([]);
    (Commandes as any).findAll.mockReset().mockResolvedValue([]);
    (Users as any).findAll.mockReset().mockResolvedValue([]);
  });
  afterAll(() => { (Users as any).findAll.mockReset().mockResolvedValue([]); });

  it('404 si la coopérative est introuvable', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(null);
    const req = { params: { idcooperative: '99' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('calcule membres à jour/en attente et le total encaissé pour la période active', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026', frais_adhesion_montant: 5000 }));
    (Hasmembers as any).findAll.mockResolvedValue([
      { toJSON: () => ({ TblEcomUserId: 10 }) },
      { toJSON: () => ({ TblEcomUserId: 20 }) },
    ]);
    (PaiementsAdhesion as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, TblEcomUserId: 10, montant: 5000, periode: '2026' }) },
    ]);
    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.adhesions).toEqual(expect.objectContaining({
      tarif: 5000, total_membres: 2, membres_a_jour: 1, membres_en_attente: 1, total_encaisse: 5000,
    }));
  });

  it('détaille la situation de chaque membre (à jour, partiel, en attente) et le reste à encaisser', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: '2026', frais_adhesion_montant: 5000 }));
    (Hasmembers as any).findAll.mockResolvedValue([10, 20, 30].map((id) => ({ toJSON: () => ({ TblEcomUserId: id }) })));
    (Users as any).findAll.mockResolvedValue([10, 20, 30].map((id) => ({ toJSON: () => ({ id, nom: `M${id}` }) })));
    (PaiementsAdhesion as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, TblEcomUserId: 10, montant: 5000, periode: '2026' }) },
      { toJSON: () => ({ id: 2, TblEcomUserId: 20, montant: 2000, periode: '2026' }) },
    ]);
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere({ params: { idcooperative: '1' }, query: {} } as unknown as Request, res);

    const a = (res.json as jest.Mock).mock.calls[0][0].data.adhesions;
    expect(a).toEqual(expect.objectContaining({ configure: true, membres_partiels: 1, total_attendu: 15000, reste_a_encaisser: 8000 }));
    expect(a.membres.map((m: any) => [m.id, m.statut, m.reste])).toEqual([[30, 'en_attente', 5000], [20, 'partiel', 3000], [10, 'a_jour', 0]]);
  });

  it('sans barème ni période, les membres sont « non configuré » et rien n’est attendu', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ frais_adhesion_periode_actuelle: null, frais_adhesion_montant: 0 }));
    (Hasmembers as any).findAll.mockResolvedValue([{ toJSON: () => ({ TblEcomUserId: 10 }) }]);
    (Users as any).findAll.mockResolvedValue([{ toJSON: () => ({ id: 10, nom: 'M10' }) }]);
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere({ params: { idcooperative: '1' }, query: {} } as unknown as Request, res);

    const a = (res.json as jest.Mock).mock.calls[0][0].data.adhesions;
    expect(a).toEqual(expect.objectContaining({ configure: false, total_attendu: 0, reste_a_encaisser: 0 }));
    expect(a.membres[0].statut).toBe('non_configure');
  });

  it('agrège les commissions coopérative/KivuGreen des approvisionnements filtrés par saison', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Historiquesmembersstocks as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, montant_commission_cooperative: 1000, montant_commission_kivugreen: 500, statut_validation_kivugreen: 'en_attente' }) },
      { toJSON: () => ({ id: 2, montant_commission_cooperative: 2000, montant_commission_kivugreen: 800, statut_validation_kivugreen: 'payee' }) },
    ]);
    const req = { params: { idcooperative: '1' }, query: { campagne: 'A', annee: '2026' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere(req, res);

    const call = (Historiquesmembersstocks as any).findAll.mock.calls[0][0];
    expect(call.include[0].where).toEqual({ campagne: 'A', annee: 2026 });

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.commissions_cooperative.cumul.approvisionnements).toBe(3000);
    expect(body.commissions_kivugreen.cumul).toEqual({ en_attente: 500, validee: 0, payee: 800 });
  });

  it('agrège aussi la commission coopérative des ventes payées (hors saison, par date)', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockResolvedValue([
      { toJSON: () => ({ id: 1, state: 3, montant_commission_cooperative: 400 }) },
      { toJSON: () => ({ id: 2, state: 0, montant_commission_cooperative: 999 }) }, // non payée - exclue
    ]);
    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere(req, res);

    const body = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(body.commissions_cooperative.cumul.ventes).toBe(400);
  });

  it('erreur 500 propre si une requête échoue', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Historiquesmembersstocks as any).findAll.mockRejectedValue(new Error('DB down'));
    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.syntheseFinanciere(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('vitrine publique (production, ventes, réputation)', () => {
  it('agrège production et ventes, dit oui/non pour la banque, sans jamais exposer les numéros', async () => {
    const { Historiquesmembersstocks } = require('../../__models/model.histories');
    const { Commandes } = require('../../__models/model.commandes');
    const { Produits } = require('../../__models/model.produits');
    const { Unites } = require('../../__models/model.unitemesures');
    const { PreparationsCommande } = require('../../__models/model.preparationscommande');
    (Cooperatives as any).findOne.mockResolvedValue({ toJSON: () => ({
      id: 1, statut: 'active', createdAt: '2024-01-10T00:00:00Z',
      comptes_bancaires: [{ banque: 'Equity', numero: '00011122233' }], mobile_money: [{ operateur: 'mpesa', numero: '0820000000' }],
    }) });
    Historiquesmembersstocks.findAll.mockResolvedValueOnce([
      { qte: 400, TblEcomProduitId: 7, TblEcomUnitesmesureId: 2, createdAt: '2025-02-01' },
      { qte: 600, TblEcomProduitId: 7, TblEcomUnitesmesureId: 2, createdAt: '2025-03-01' },
    ]);
    Produits.findAll.mockResolvedValueOnce([{ id: 7, produit: 'Café' }]);
    Unites.findAll.mockResolvedValueOnce([{ id: 2, unity: 'kg' }]);
    Commandes.findAll.mockResolvedValueOnce([{ transaction: 'T1', qte: 50, state: 4, createdby: 9 }]);
    PreparationsCommande.findAll.mockResolvedValueOnce([{ etape: 'en_route' }, { etape: 'acceptee' }, { etape: 'prete_transfert' }]);
    const res = mockRes();
    await __controllerCooperatives.vitrine({ params: { idcooperative: '1' } } as unknown as Request, res);
    const data = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(data.production).toMatchObject({ apports: 2, total_kg: 1000, produits: [{ produit: 'Café', quantite: 1000 }] });
    expect(data.ventes).toEqual({ commandes_livrees: 1, clients_servis: 1, quantite_vendue: 50 });
    expect(data.finances).toEqual({ compte_bancaire: true, mobile_money_pro: true });
    expect(data.reputation.nouvelle).toBe(false);
    expect(JSON.stringify(data)).not.toMatch(/00011122233|0820000000|Equity/);
  });

  it('coopérative non active : 404', async () => {
    (Cooperatives as any).findOne.mockResolvedValue({ toJSON: () => ({ id: 2, statut: 'en_attente' }) });
    const res = mockRes();
    await __controllerCooperatives.vitrine({ params: { idcooperative: '2' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
