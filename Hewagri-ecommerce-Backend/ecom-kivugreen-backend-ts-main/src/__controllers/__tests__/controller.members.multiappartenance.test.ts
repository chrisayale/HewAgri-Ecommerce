import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn().mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
  },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), update: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.hasmembers', () => ({ Hasmembers: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.extras', () => ({ Extras: mockModel() }));
jest.mock('../../__services/serives.all', () => ({
  Services: {
    onGenerateCardMember: jest.fn(),
    addMemberToCoopec: jest.fn(),
    onSendSMS: jest.fn().mockResolvedValue({}),
  },
}));

import { __controllerMembers } from '../controller.members';
import { Users } from '../../__models/model.users';
import { Hasmembers } from '../../__models/model.hasmembers';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>) {
  return { toJSON: () => data };
}

describe('controller.members - multi-appartenance (identite + attacher)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('identite - recherche par carte ou téléphone', () => {
    it("404 si la carte scannée est inconnue", async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(null);
      const req = { query: { carte: 'XYZ' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.identite(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("retourne l'identité de base SANS donnée financière/stock, avec deja_membre_ici=false", async () => {
      ((Hasmembers as any).findOne as jest.Mock)
        .mockResolvedValueOnce(row({ TblEcomUserId: 42 })) // lookup par carte
        .mockResolvedValueOnce(null); // pas déjà membre de la coop courante
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba', phone: '+243800000001' }));
      const req = { query: { carte: 'XYZ' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.identite(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.nom).toBe('Mukeba');
      expect(body.deja_membre_ici).toBe(false);
      expect(body.montant_commission_kivugreen).toBeUndefined();
      expect(body.stocks).toBeUndefined();
    });

    it("deja_membre_ici=true si ce membre a déjà une adhésion dans la coopérative courante", async () => {
      ((Hasmembers as any).findOne as jest.Mock)
        .mockResolvedValueOnce(row({ TblEcomUserId: 42 }))
        .mockResolvedValueOnce(row({ id: 1 })); // adhésion déjà existante
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba' }));
      const req = { query: { carte: 'XYZ' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.identite(req, res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.deja_membre_ici).toBe(true);
    });
  });

  describe('attacher - rattachement sans doublon', () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        body: { id_user: 42 },
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it("409 si le membre est déjà rattaché à cette coopérative (bloque le doublon)", async () => {
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba', phone: '+243800000001', cooperative_principale_id: 9 }));
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({ id: 1 })); // déjà membre de la coop 5

      const res = mockRes();
      await __controllerMembers.attacher(fakeReq(), res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(Services.addMemberToCoopec).not.toHaveBeenCalled();
    });

    it("rattache comme membre SECONDAIRE (est_principale=false) un membre ayant déjà une coopérative principale ailleurs", async () => {
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba', phone: '+243800000001', cooperative_principale_id: 9 }));
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(null); // pas encore membre de la coop 5
      (Services.onGenerateCardMember as jest.Mock).mockResolvedValue({ code: 200, data: { card: 'CARD', expiresInString: '2027-01-01', expiresInUnix: 123 } });
      (Services.addMemberToCoopec as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: { id: 1 } }));

      const res = mockRes();
      await __controllerMembers.attacher(fakeReq(), res);

      expect(res.status).toHaveBeenCalledWith(200);
      const payload = (Services.addMemberToCoopec as jest.Mock).mock.calls[0][0].inputs;
      expect(payload.idcooperative).toBe(5);
      expect(payload.est_principale).toBe(false);
      expect(Users.update).not.toHaveBeenCalled(); // coopérative principale déjà fixée, jamais réécrite
    });

    it("désigne cette coopérative comme PRINCIPALE si le membre n'en a encore aucune (rattrapage historique)", async () => {
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba', phone: '+243800000001', cooperative_principale_id: null }));
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(null);
      (Services.onGenerateCardMember as jest.Mock).mockResolvedValue({ code: 200, data: { card: 'CARD', expiresInString: '2027-01-01', expiresInUnix: 123 } });
      (Services.addMemberToCoopec as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: { id: 1 } }));

      const res = mockRes();
      await __controllerMembers.attacher(fakeReq(), res);

      const payload = (Services.addMemberToCoopec as jest.Mock).mock.calls[0][0].inputs;
      expect(payload.est_principale).toBe(true);
      expect(Users.update).toHaveBeenCalledWith({ cooperative_principale_id: 5 }, { where: { id: 42 } });
    });

    it("403 si l'appelant n'a aucune coopérative associée (et n'est pas super_admin)", async () => {
      const res = mockRes();
      await __controllerMembers.attacher(fakeReq({ currentuser: { __id: 1, roles: [3], id_cooperative: undefined } }), res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(Services.addMemberToCoopec).not.toHaveBeenCalled();
    });

    it("isolation stricte : un manager (rôle 3) ne peut PAS injecter un id_cooperative dans le body pour rattacher le membre à une AUTRE coopérative que la sienne", async () => {
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ id: 42, nom: 'Mukeba', phone: '+243800000001', cooperative_principale_id: 9 }));
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(null);
      (Services.onGenerateCardMember as jest.Mock).mockResolvedValue({ code: 200, data: { card: 'CARD', expiresInString: '2027-01-01', expiresInUnix: 123 } });
      (Services.addMemberToCoopec as jest.Mock).mockImplementation(({ cb }: any) => cb(undefined, { code: 200, data: { id: 1 } }));

      const res = mockRes();
      // currentuser.id_cooperative=5, mais le body tente de forcer id_cooperative=999
      await __controllerMembers.attacher(fakeReq({ body: { id_user: 42, id_cooperative: 999 } }), res);

      const payload = (Services.addMemberToCoopec as jest.Mock).mock.calls[0][0].inputs;
      expect(payload.idcooperative).toBe(5); // toujours la coopérative RÉELLE de l'appelant, jamais 999
    });
  });

  describe('profilcooperatif - profil détaillé POS (coopérative active, principale/secondaire, carte)', () => {
    function fakeReq(overrides: Record<string, any> = {}) {
      return {
        params: { id_membre: '42' },
        query: {},
        currentuser: { __id: 1, roles: [3], id_cooperative: 5 },
        ...overrides,
      } as unknown as Request;
    }

    it("self-access (espace agriculteur E-commerce) : le membre consulte SON propre profil dans la coopérative de son choix via ?id_cooperative=", async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({
        est_principale: false, statut: 'actif', carte: 'QR123',
        date_achat_carte: null, date_expiration_carte: null,
        __tbl_ecom_cooperative: { id: 9, cooperative: 'Coop C' },
      }));
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative_principale_id: 5 }));

      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq({
        query: { id_cooperative: '9' },
        currentuser: { __id: 42, roles: [5] }, // client e-commerce, pas de id_cooperative sur son token
      }), res);

      expect(Hasmembers.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { TblEcomUserId: 42, TblEcomCooperativeId: 9 } }));
      expect(res.status).not.toHaveBeenCalledWith(403);
    });

    it("403 : un client (rôle 5) ne peut PAS consulter le profil d'un AUTRE membre", async () => {
      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq({
        query: { id_cooperative: '9' },
        currentuser: { __id: 999, roles: [5] },
      }), res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(Hasmembers.findOne).not.toHaveBeenCalled();
    });

    it("404 si ce membre n'appartient pas à la coopérative ACTIVE de l'appelant", async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(null);
      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq(), res);
      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("signale la coopérative PRINCIPALE quand elle diffère de la coopérative active (membre secondaire ici)", async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({
        est_principale: false, statut: 'actif', carte: 'QR123',
        date_achat_carte: null, date_expiration_carte: null,
        __tbl_ecom_cooperative: { id: 5, cooperative: 'Coop B' },
      }));
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative_principale_id: 9 }));
      ((Cooperatives as any).findOne as jest.Mock).mockResolvedValue(row({ id: 9, cooperative: 'Coop A (principale)' }));

      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq(), res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.est_principale).toBe(false);
      expect(body.cooperative_principale.cooperative).toBe('Coop A (principale)');
      expect(body.carte_pvc.statut).toBe('non_achetee');
    });

    it('cooperative_principale=null quand la coopérative active EST la principale', async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({
        est_principale: true, statut: 'actif', carte: 'QR123',
        date_achat_carte: null, date_expiration_carte: null,
        __tbl_ecom_cooperative: { id: 5, cooperative: 'Coop B' },
      }));
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative_principale_id: 5 }));

      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq(), res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.est_principale).toBe(true);
      expect(body.cooperative_principale).toBeNull();
    });

    it("expose le proche (lien/nom/téléphone) quand le membre est SANS téléphone personnel", async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({
        est_principale: true, statut: 'actif', carte: 'QR123',
        date_achat_carte: null, date_expiration_carte: null,
        __tbl_ecom_cooperative: { id: 5, cooperative: 'Coop B' },
      }));
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({
        cooperative_principale_id: 5, a_telephone: false,
        lien_proche: 'Père', nom_proche: 'Paul Mukeba', telephone_proche: '0800000099',
      }));

      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq(), res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.a_telephone).toBe(false);
      expect(body.proche).toEqual({ lien: 'Père', nom: 'Paul Mukeba', telephone: '0800000099' });
    });

    it('proche=null quand le membre a un téléphone personnel', async () => {
      ((Hasmembers as any).findOne as jest.Mock).mockResolvedValue(row({
        est_principale: true, statut: 'actif', carte: 'QR123',
        date_achat_carte: null, date_expiration_carte: null,
        __tbl_ecom_cooperative: { id: 5, cooperative: 'Coop B' },
      }));
      ((Users as any).findOne as jest.Mock).mockResolvedValue(row({ cooperative_principale_id: 5, a_telephone: true }));

      const res = mockRes();
      await __controllerMembers.profilcooperatif(fakeReq(), res);

      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.a_telephone).toBe(true);
      expect(body.proche).toBeNull();
    });
  });

  describe('mesCooperatives - espace agriculteur E-commerce (self-access strict)', () => {
    it('le membre peut lister SES PROPRES coopératives (principale + secondaires)', async () => {
      (Hasmembers.findAll as jest.Mock).mockResolvedValue([row({ id: 1, est_principale: true }), row({ id: 2, est_principale: false })]);
      const req = { params: { id_membre: '42' }, currentuser: { __id: 42, roles: [5] } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.mesCooperatives(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = (res.json as jest.Mock).mock.calls[0][0].data;
      expect(body.count).toBe(2);
    });

    it("403 : un autre utilisateur (même un manager) ne peut PAS consulter la liste d'un AUTRE membre", async () => {
      const req = { params: { id_membre: '42' }, currentuser: { __id: 1, roles: [3], id_cooperative: 5 } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.mesCooperatives(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(Hasmembers.findAll).not.toHaveBeenCalled();
    });

    it('le super_admin peut consulter la liste de n\'importe quel membre', async () => {
      (Hasmembers.findAll as jest.Mock).mockResolvedValue([]);
      const req = { params: { id_membre: '42' }, currentuser: { __id: 1, roles: [1] } } as unknown as Request;
      const res = mockRes();

      await __controllerMembers.mesCooperatives(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
