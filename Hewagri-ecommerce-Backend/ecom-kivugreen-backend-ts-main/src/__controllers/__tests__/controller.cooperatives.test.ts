import { Request, Response } from 'express';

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
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: {} }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: {} }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.credits', () => ({ Credits: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.histories', () => ({ Historiquesmembersstocks: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.stocks', () => ({ Stocks: { findAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('../../__models/model.dossierscredit', () => ({ DossiersCredit: { findOne: jest.fn().mockResolvedValue(null) } }));
jest.mock('../../__services/serives.all', () => ({ Services: {} }));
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

describe('controller.cooperatives.demande (ecommerce/mobile POS -> toujours en_attente)', () => {
  it('rejette une demande sans cooperative/phone/adresse', async () => {
    const req = { body: { phone: '+243800000000' }, currentuser: { __id: 7 } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('rejette un pin qui ne fait pas 4 chiffres', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', pin: '12' },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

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

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it('rejette plus de 4 entrées mobile_money', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: Array(5).fill(UN_MOBILE_MONEY[0]) },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette un opérateur mobile money invalide', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: [{ operateur: 'PayPal', numero: '123', nom_compte: 'X' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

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

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('accepte 0 compte bancaire (facultatif)', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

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

    await __controllerCooperatives.demande(req, res);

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

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
    expect((Cooperatives as any).create).not.toHaveBeenCalled();
  });

  it("rejette le rôle 'Autre' sans autre_role précisé", async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, comite_gestion: [{ nom: 'X', role: 'Autre' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette une culture vide dans cultures_cultivees', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, cultures_cultivees: ['Manioc', '  '] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette a_parcelles_communautaires=true sans aucune parcelle fournie', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: true, parcelles_communautaires: [] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('rejette une parcelle communautaire sans superficie numérique', async () => {
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: true, parcelles_communautaires: [{ code_parcelle: 'Champ 1' }] },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('accepte a_parcelles_communautaires=false sans parcelle', async () => {
    (Cooperatives as any).create.mockResolvedValue(fakeCoop({ statut: 'en_attente' }));
    const req = {
      body: { cooperative: 'Coop A', phone: '+243800000000', adresse: 'Goma', mobile_money: UN_MOBILE_MONEY, a_parcelles_communautaires: false },
      currentuser: { __id: 7 },
    } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.demande(req, res);

    const payload = (Cooperatives as any).create.mock.calls[0][0];
    expect(payload.a_parcelles_communautaires).toBe(false);
    expect(payload.parcelles_communautaires).toEqual([]);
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
});

describe('controller.cooperatives.getonebyid (taux_digitalisation_membres)', () => {
  it('null si nombre_membres_declares non renseigné', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: null, __tbl_ecom_users: [{ id: 1 }, { id: 2 }] }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ taux_digitalisation_membres: null, membres_digitalises: 2 }),
    }));
  });

  it('calcule le ratio membres digitalisés / effectif déclaré', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({ nombre_membres_declares: 10, __tbl_ecom_users: [{ id: 1 }, { id: 2 }, { id: 3 }] }));
    const req = { params: { idcooperative: '1' } } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.getonebyid(req, res, (() => {}) as any);
    await new Promise(process.nextTick);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ taux_digitalisation_membres: 30, membres_digitalises: 3 }),
    }));
  });
});

describe('controller.cooperatives.dashboard (mini-dashboard, réservé au super_admin via superAdminOnly sur la route)', () => {
  beforeEach(() => {
    (Commandes as any).findAll.mockReset().mockResolvedValue([]);
    (Credits as any).findAll.mockReset().mockResolvedValue([]);
    (DossiersCredit as any).findOne.mockReset().mockResolvedValue(null);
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
    expect(body.profil.taux_digitalisation_membres).toBe(0);
    expect(body.kpis.ventes).toEqual({ count: 1, valorisation: { USD: 100 } });
    expect(body.kpis.credits.membre.taux_remboursement_interne_pct).toBe(100);
    expect(body.dossier_credit).toEqual(expect.objectContaining({ reference: 'DC-COOP-2025-1', score: 71, classe: 'B' }));
    expect(body.activites_recentes[0].type).toBe('dossier_credit'); // le plus récent (2025-03-01)
    expect(body.activites_recentes).toHaveLength(3);
  });

  it('erreur 500 propre si une requête échoue', async () => {
    (Cooperatives as any).findOne.mockResolvedValue(fakeCoop({}));
    (Commandes as any).findAll.mockRejectedValue(new Error('DB down'));
    const req = { params: { idcooperative: '1' }, query: {} } as unknown as Request;
    const res = mockRes();

    await __controllerCooperatives.dashboard(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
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
});
