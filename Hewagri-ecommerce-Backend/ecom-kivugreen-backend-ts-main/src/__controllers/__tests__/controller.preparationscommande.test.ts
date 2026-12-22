import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.transporteurs', () => ({ Transporteurs: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }) } }));

import { __controllerPreparationsCommande } from '../controller.preparationscommande';
import { PreparationsCommande } from '../../__models/model.preparationscommande';
import { Commandes } from '../../__models/model.commandes';
import { Configs } from '../../__models/model.configs';
import { Transporteurs } from '../../__models/model.transporteurs';
import { Services } from '../../__services/serives.all';
import { Cooperatives } from '../../__models/model.cooperatives';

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

const COOP = { __id: 1, roles: [3], id_cooperative: 5 };

beforeEach(() => {
  jest.clearAllMocks();
  (Commandes.findAll as jest.Mock).mockResolvedValue([]);
});

describe('controller.preparationscommande.accepter / refuser (motif + pénalité)', () => {
  it('accepte une commande nouvelle', async () => {
    const prepa = row(PreparationsCommande, { id: 1, etape: 'nouvelle', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);

    const req = { params: { id: '1' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.accepter(req, res);

    expect(prepa.update).toHaveBeenCalledWith({ etape: 'acceptee' });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('refuse sans motif -> 406, aucune mise à jour', async () => {
    const req = { params: { id: '1' }, body: {}, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.refuser(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(PreparationsCommande.findOne).not.toHaveBeenCalled();
  });

  it('refuse avec motif : applique la pénalité configurée (Configs.penalite_refus_commande)', async () => {
    const prepa = row(PreparationsCommande, { id: 1, etape: 'nouvelle', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    (Configs.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ penalite_refus_commande: 12000 }) });

    const req = { params: { id: '1' }, body: { motif_refus: 'Rupture de stock' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.refuser(req, res);

    expect(prepa.update).toHaveBeenCalledWith({ etape: 'refusee', motif_refus: 'Rupture de stock', penalite_appliquee: 12000 });
  });

  it("406 si la commande n'est plus 'nouvelle' (déjà traitée)", async () => {
    const prepa = row(PreparationsCommande, { id: 1, etape: 'acceptee', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '1' }, body: { motif_refus: 'x' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.refuser(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(prepa.update).not.toHaveBeenCalled();
  });
});

describe('controller.preparationscommande.proposerPreparation / validerPreparation / refuserPreparation', () => {
  it('propose un créneau (réinitialise statut_validation_preparation à en_attente)', async () => {
    const prepa = row(PreparationsCommande, { id: 2, etape: 'acceptee', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '2' }, body: { date_fin_preparation_proposee: '2026-01-10T10:00:00Z' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.proposerPreparation(req, res);
    expect(prepa.update).toHaveBeenCalledWith(expect.objectContaining({ statut_validation_preparation: 'en_attente' }));
  });

  it('KivuGreen/Admin valide le créneau proposé', async () => {
    const prepa = row(PreparationsCommande, { id: 2, etape: 'acceptee', date_fin_preparation_proposee: '2026-01-10T10:00:00Z', statut_validation_preparation: 'en_attente' });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '2' } } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.validerPreparation(req, res);
    expect(prepa.update).toHaveBeenCalledWith({ statut_validation_preparation: 'validee', motif_refus_preparation: null });
  });

  it('KivuGreen/Admin refuse le créneau sans motif -> 406', async () => {
    const req = { params: { id: '2' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.refuserPreparation(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('KivuGreen/Admin refuse le créneau avec motif', async () => {
    const prepa = row(PreparationsCommande, { id: 2, etape: 'acceptee', date_fin_preparation_proposee: '2026-01-10T10:00:00Z', statut_validation_preparation: 'en_attente' });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '2' }, body: { motif_refus_preparation: 'Créneau trop tardif' } } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.refuserPreparation(req, res);
    expect(prepa.update).toHaveBeenCalledWith({ statut_validation_preparation: 'refusee', motif_refus_preparation: 'Créneau trop tardif' });
  });
});

describe("controller.preparationscommande.confirmerPret / preparerTransfert / demarrerDepart", () => {
  it("refuse de confirmer 'prêt' si le créneau n'est pas encore validé", async () => {
    const prepa = row(PreparationsCommande, { id: 3, etape: 'acceptee', id_cooperative: 5, statut_validation_preparation: 'en_attente' });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '3' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.confirmerPret(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it("confirme 'prêt' une fois le créneau validé", async () => {
    const prepa = row(PreparationsCommande, { id: 3, etape: 'acceptee', id_cooperative: 5, statut_validation_preparation: 'validee' });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '3' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.confirmerPret(req, res);
    expect(prepa.update).toHaveBeenCalledWith({ etape: 'prete_transfert' });
  });

  it('refuse le transfert sans chauffeur/plaque', async () => {
    const prepa = row(PreparationsCommande, { id: 3, etape: 'prete_transfert', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '3' }, body: {}, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.preparerTransfert(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(prepa.update).not.toHaveBeenCalled();
  });

  it('enregistre chauffeur + plaque + transporteur partenaire, passe à transfert_prepare', async () => {
    const prepa = row(PreparationsCommande, { id: 3, etape: 'prete_transfert', id_cooperative: 5 });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(row(Transporteurs, { id: 7, statut: 'active' }));
    const req = { params: { id: '3' }, body: { chauffeur_nom: 'Kalala', vehicule_plaque: 'CGO-1234', id_transporteur: 7 }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.preparerTransfert(req, res);
    expect(prepa.update).toHaveBeenCalledWith({ chauffeur_nom: 'Kalala', vehicule_plaque: 'CGO-1234', id_transporteur: 7, etape: 'transfert_prepare' });
  });

  it("le bouton Départ horodate date_depart et passe à l'étape en_route", async () => {
    const prepa = row(PreparationsCommande, { id: 3, etape: 'transfert_prepare', id_cooperative: 5, chauffeur_nom: 'Kalala', vehicule_plaque: 'CGO-1234' });
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(prepa);
    const req = { params: { id: '3' }, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    const avant = Date.now();
    await __controllerPreparationsCommande.demarrerDepart(req, res);

    expect(prepa.update).toHaveBeenCalledTimes(1);
    const payload = (prepa.update as jest.Mock).mock.calls[0][0];
    expect(payload.etape).toBe('en_route');
    expect(payload.date_depart.getTime()).toBeGreaterThanOrEqual(avant);
  });
});

describe('controller.preparationscommande.list - risque de pénalité', () => {
  it('signale risque_penalite=true quand le créneau validé est dépassé sans confirmation', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    (PreparationsCommande.findAll as jest.Mock).mockResolvedValue([
      row(PreparationsCommande, { id: 4, etape: 'acceptee', id_cooperative: 5, transaction: 'T1', date_fin_preparation_proposee: hier }),
    ]);
    const req = { query: {}, currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.list(req, res);

    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.rows[0].risque_penalite).toBe(true);
  });
});

describe('controller.preparationscommande.rappels - relances quasi quotidiennes', () => {
  it('relance (SMS + horodatage) une préparation sans rappel préalable, et signale le risque de pénalité', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const prepa = row(PreparationsCommande, { id: 5, etape: 'acceptee', id_cooperative: 5, transaction: 'T2', date_fin_preparation_proposee: hier, dernier_rappel_le: null });
    (PreparationsCommande.findAll as jest.Mock).mockResolvedValue([prepa]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ phone: '+243800000000', cooperative: 'Coop A' }) });

    const req = { currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.rappels(req, res);
    await new Promise(process.nextTick);

    expect(prepa.update).toHaveBeenCalledWith(expect.objectContaining({ dernier_rappel_le: expect.any(Date) }));
    expect(Services.onSendSMS).toHaveBeenCalledWith(expect.objectContaining({ to: '+243800000000' }));
    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.rows[0].risque_penalite).toBe(true);
  });

  it('ne relance pas deux fois dans les 24h (dernier_rappel_le récent)', async () => {
    const ilYaUneHeure = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const prepa = row(PreparationsCommande, { id: 6, etape: 'acceptee', id_cooperative: 5, transaction: 'T3', date_fin_preparation_proposee: new Date().toISOString(), dernier_rappel_le: ilYaUneHeure });
    (PreparationsCommande.findAll as jest.Mock).mockResolvedValue([prepa]);

    const req = { currentuser: COOP } as unknown as Request;
    const res = mockRes();
    await __controllerPreparationsCommande.rappels(req, res);

    expect(prepa.update).not.toHaveBeenCalled();
    expect(Services.onSendSMS).not.toHaveBeenCalled();
    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.count).toBe(0);
  });
});

describe('controller.preparationscommande.listPourAdmin - suivi toutes coopératives', () => {
  it('liste toutes les expéditions et les commandes payées sans expédition, avec coopérative et transporteur', async () => {
    (PreparationsCommande.findAll as jest.Mock).mockResolvedValue([
      row(PreparationsCommande, { id: 1, transaction: 'T1', id_cooperative: 5, etape: 'acceptee', statut_validation_preparation: 'en_attente', date_fin_preparation_proposee: '2099-01-01' }),
      row(PreparationsCommande, { id: 2, transaction: 'T2', id_cooperative: 6, etape: 'en_route', statut_validation_preparation: 'validee', id_transporteur: 9 }),
    ]);
    (Commandes.findAll as jest.Mock).mockResolvedValue([
      { id: 10, transaction: 'T1', id_cooperative: 5, state: 3, prix_total: 1000, createdAt: '2026-12-01' },
      { id: 11, transaction: 'T2', id_cooperative: 6, state: 3, prix_total: 2000, createdAt: '2026-12-02' },
      { id: 12, transaction: 'T3', id_cooperative: 5, state: 3, prix_total: 500, createdAt: '2026-12-03' },
    ]);
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([{ id: 5, cooperative: 'Coop A' }, { id: 6, cooperative: 'Coop B' }]);
    (Transporteurs.findAll as jest.Mock).mockResolvedValue([{ id: 9, nom: 'Trans Kivu' }]);

    const res = mockRes();
    await __controllerPreparationsCommande.listPourAdmin({ params: {}, query: {} } as unknown as Request, res);

    expect(res.status).toHaveBeenCalledWith(200);
    // Plus de filtre « en_attente » : toutes les expéditions sont lues.
    expect((PreparationsCommande.findAll as jest.Mock).mock.calls[0][0].where).toBeUndefined();
    const payload = (res.json as jest.Mock).mock.calls[0][0].data;
    expect(payload.count).toBe(3);
    const parRef = Object.fromEntries(payload.rows.map((r: any) => [r.transaction, r]));
    expect(parRef.T1.cooperative.cooperative).toBe('Coop A');
    expect(parRef.T1.phase).toBe('preparation');
    expect(parRef.T2.transporteur.nom).toBe('Trans Kivu');
    expect(parRef.T3.id).toBeNull(); // payée, sans expédition
    expect(payload.synthese.creneaux_a_valider).toBe(1);
  });
});
