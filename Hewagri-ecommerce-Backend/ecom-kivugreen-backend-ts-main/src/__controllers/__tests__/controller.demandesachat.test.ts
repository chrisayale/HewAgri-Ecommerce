import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}) } }));

function mockModel() {
  class M { }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn().mockResolvedValue([]), create: jest.fn(), count: jest.fn().mockResolvedValue(0), update: jest.fn().mockResolvedValue([1]) });
  return M as any;
}
jest.mock('../../__models/model.demandesachat', () => ({ DemandesAchat: mockModel(), OffresDemande: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.produits', () => ({ Produits: mockModel() }));
jest.mock('../../__models/model.users', () => ({ Users: mockModel() }));
jest.mock('../../__models/model.zoneslivraison', () => ({ ZonesLivraison: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }) } }));

import { __controllerDemandesAchat as C } from '../controller.demandesachat';
import { DemandesAchat, OffresDemande } from '../../__models/model.demandesachat';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Users } from '../../__models/model.users';
import { Services } from '../../__services/serives.all';

const res = () => { const r: any = {}; r.status = jest.fn().mockReturnValue(r); r.json = jest.fn().mockReturnValue(r); r.setHeader = jest.fn(); return r as Response; };
const ligne = (data: any) => ({ ...data, toJSON: () => data, update: jest.fn(async (v: any) => Object.assign(data, v)) });
const corps = (r: any) => (r.json as jest.Mock).mock.calls[0][0];
const attendre = () => new Promise((ok) => setTimeout(ok, 0));
const demain = () => new Date(Date.now() + 86400000);
const jourDans = (j: number) => new Date(Date.now() + j * 86400000 + 2 * 3600000).toISOString().slice(0, 10);

beforeEach(() => { jest.clearAllMocks(); (DemandesAchat.findAll as jest.Mock).mockResolvedValue([]); (OffresDemande.findAll as jest.Mock).mockResolvedValue([]); (Cooperatives.findAll as jest.Mock).mockResolvedValue([]); });

describe('client', () => {
  const body = { produit: 'Haricot rouge', quantite: 2, unite: 'tonne', prix_unitaire: 1000, devise: 'USD', conditions_livraison: 'entrepot_kivugreen', lieu_livraison: 'Goma', conditions_paiement: 'livraison', modes_paiement: ['mobile_money'], date_limite: jourDans(5) };

  it('refuse un visiteur non connecté', async () => {
    const r = res(); await C.creer({ body } as any, r);
    expect(r.status).toHaveBeenCalledWith(401);
  });

  it('publie la demande, lui donne une référence et prévient chaque coopérative active une seule fois', async () => {
    (Users.findOne as jest.Mock).mockResolvedValue(ligne({ id: 9, prenom: 'Awa', nom: 'Kahindo', phone: '+243811111111' }));
    const cree = ligne({ id: 42, statut: 'ouverte', date_limite: demain(), quantite: '2.00', prix_unitaire: '1000.00', unite: 'tonne', produit: 'Haricot rouge', devise: 'USD', lieu_livraison: 'Goma', conditions_paiement: 'livraison' });
    (DemandesAchat.create as jest.Mock).mockResolvedValue(cree);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([ligne({ id: 1, phone: '0825391607' }), ligne({ id: 2, phone: '0825391607' }), ligne({ id: 3, phone: '12' })]);
    const r = res();
    await C.creer({ body, currentuser: { __id: 9 } } as any, r);
    await attendre(); await attendre();
    expect(r.status).toHaveBeenCalledWith(201);
    expect((DemandesAchat.create as jest.Mock).mock.calls[0][0]).toMatchObject({ id_client: 9, client_nom: 'Awa Kahindo', client_phone: '+243811111111', statut: 'ouverte' });
    expect(cree.update).toHaveBeenCalledWith({ reference: expect.stringMatching(/^DA-\d{4}-00042$/) });
    expect(Services.onSendSMS).toHaveBeenCalledTimes(1);
    expect((Services.onSendSMS as jest.Mock).mock.calls[0][0].content).toContain('2 tonnes de Haricot rouge');
  });

  it('limite le nombre de demandes ouvertes', async () => {
    (DemandesAchat.count as jest.Mock).mockResolvedValue(10);
    const r = res(); await C.creer({ body, currentuser: { __id: 9 } } as any, r);
    expect(r.status).toHaveBeenCalledWith(409);
  });

  it("retient une offre, écarte les autres et prévient la coopérative avec le contact du client", async () => {
    const d = ligne({ id: 42, reference: 'DA-2612-00042', statut: 'ouverte', date_limite: demain(), client_nom: 'Awa Kahindo', client_phone: '+243811111111', produit: 'Haricot rouge' });
    (DemandesAchat.findOne as jest.Mock).mockResolvedValue(d);
    (OffresDemande.findOne as jest.Mock).mockResolvedValue(ligne({ id: 5, id_demande: 42, id_cooperative: 3, statut: 'envoyee' }));
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(ligne({ id: 3, cooperative: 'COOPABU', phone: '0825391607' }));
    const r = res();
    await C.retenirOffre({ params: { id: '42', idoffre: '5' }, currentuser: { __id: 9 } } as any, r);
    expect(r.status).toHaveBeenCalledWith(200);
    expect(d.update).toHaveBeenCalledWith({ statut: 'attribuee', id_offre_retenue: 5 });
    expect((OffresDemande.update as jest.Mock).mock.calls[0][0]).toEqual({ statut: 'non_retenue' });
    expect((Services.onSendSMS as jest.Mock).mock.calls[0][0].content).toContain('+243811111111');
    expect(corps(r).data.cooperative).toEqual({ nom: 'COOPABU', telephone: '0825391607' });
  });

  it("ne cache le téléphone de la coopérative que tant que l'offre n'est pas retenue", async () => {
    (DemandesAchat.findAll as jest.Mock).mockResolvedValue([ligne({ id: 42, statut: 'attribuee', date_limite: demain(), quantite: 2, prix_unitaire: 1 })]);
    (OffresDemande.findAll as jest.Mock).mockResolvedValue([ligne({ id: 5, id_demande: 42, id_cooperative: 3, statut: 'retenue', quantite: 2, prix_unitaire: 1 }), ligne({ id: 6, id_demande: 42, id_cooperative: 4, statut: 'non_retenue', quantite: 2, prix_unitaire: 1 })]);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([ligne({ id: 3, cooperative: 'A', phone: '0811' }), ligne({ id: 4, cooperative: 'B', phone: '0822' })]);
    const r = res(); await C.mesDemandes({ currentuser: { __id: 9 } } as any, r);
    const offres = corps(r).data.rows[0].offres;
    expect(offres.map((o: any) => o.cooperative.telephone)).toEqual(['0811', null]);
  });
});

describe('coopérative (POS)', () => {
  const ouverte = () => ligne({ id: 42, reference: 'DA-2612-00042', statut: 'ouverte', date_limite: demain(), quantite: '2.00', unite: 'tonne', devise: 'USD', client_phone: '+243811111111', client_nom: 'Awa Kahindo', createdAt: new Date() });

  it("envoie l'offre de la coopérative de l'appelant et prévient le client", async () => {
    (DemandesAchat.findOne as jest.Mock).mockResolvedValue(ouverte());
    (OffresDemande.findOne as jest.Mock).mockResolvedValue(null);
    (OffresDemande.create as jest.Mock).mockImplementation(async (v: any) => ligne({ id: 7, ...v }));
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(ligne({ cooperative: 'Coopérative Abu', sigle: 'COOPABU' }));
    const r = res();
    await C.envoyerOffre({ params: { id: '42' }, body: { quantite: 2, prix_unitaire: 950, delai_livraison_jours: 4, id_cooperative: 99 }, currentuser: { __id: 5, roles: [3], id_cooperative: 3 } } as any, r);
    expect(r.status).toHaveBeenCalledWith(201);
    expect((OffresDemande.create as jest.Mock).mock.calls[0][0]).toMatchObject({ id_demande: 42, id_cooperative: 3, statut: 'envoyee' });
    expect((Services.onSendSMS as jest.Mock).mock.calls[0][0].content).toContain('COOPABU répond');
  });

  it('modifie une offre existante sans renvoyer de notification', async () => {
    (DemandesAchat.findOne as jest.Mock).mockResolvedValue(ouverte());
    const existante = ligne({ id: 7, statut: 'envoyee' });
    (OffresDemande.findOne as jest.Mock).mockResolvedValue(existante);
    const r = res();
    await C.envoyerOffre({ params: { id: '42' }, body: { quantite: 1, prix_unitaire: 900, delai_livraison_jours: 3 }, currentuser: { roles: [3], id_cooperative: 3 } } as any, r);
    expect(r.status).toHaveBeenCalledWith(200);
    expect(existante.update).toHaveBeenCalled();
    expect(Services.onSendSMS).not.toHaveBeenCalled();
  });

  it("refuse une offre sur une demande close", async () => {
    (DemandesAchat.findOne as jest.Mock).mockResolvedValue(ligne({ id: 42, statut: 'ouverte', date_limite: new Date(Date.now() - 1000), quantite: 2 }));
    const r = res();
    await C.envoyerOffre({ params: { id: '42' }, body: { quantite: 1, prix_unitaire: 900, delai_livraison_jours: 3 }, currentuser: { roles: [3], id_cooperative: 3 } } as any, r);
    expect(r.status).toHaveBeenCalledWith(406);
  });

  it("liste : masque l'identité du client tant que l'offre n'est pas retenue et marque les nouvelles", async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(ligne({ id: 3, demandes_vues_le: new Date(Date.now() - 3600000) }));
    (DemandesAchat.findAll as jest.Mock).mockResolvedValueOnce([ouverte()]).mockResolvedValue([]);
    const r = res();
    await C.listePOS({ query: {}, currentuser: { roles: [3], id_cooperative: 3 } } as any, r);
    const { rows, synthese } = corps(r).data;
    expect(rows[0].client).toEqual({ nom: 'Awa' });
    expect(rows[0].nouvelle).toBe(true);
    expect(synthese).toMatchObject({ ouvertes: 1, nouvelles: 1, mes_offres: 0 });
  });

  it('refuse un compte sans coopérative', async () => {
    const r = res(); await C.listePOS({ query: {}, currentuser: { roles: [3] } } as any, r);
    expect(r.status).toHaveBeenCalledWith(403);
  });
});
