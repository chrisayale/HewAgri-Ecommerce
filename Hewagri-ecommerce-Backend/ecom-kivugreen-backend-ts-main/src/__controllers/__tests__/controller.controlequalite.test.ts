import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn(), count: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.controlequalite', () => ({ ControleQualites: mockModel() }));
jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: mockModel() }));
jest.mock('../../__models/model.commandes', () => ({ Commandes: mockModel() }));
jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: mockModel() }));
jest.mock('../../__models/model.configs', () => ({ Configs: mockModel() }));
jest.mock('../../__models/model.typelivraison', () => ({ Typelivraisons: mockModel() }));
jest.mock('../../__services/serives.all', () => ({ Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }), enregistrerAudit: jest.fn().mockResolvedValue(undefined) } }));

import { __controllerControleQualite } from '../controller.controlequalite';
import { ControleQualites } from '../../__models/model.controlequalite';
import { PreparationsCommande } from '../../__models/model.preparationscommande';
import { Commandes } from '../../__models/model.commandes';
import { Cooperatives } from '../../__models/model.cooperatives';
import { Configs } from '../../__models/model.configs';
import { Typelivraisons } from '../../__models/model.typelivraison';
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

describe('controller.controlequalite.effectuerControle', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return {
      params: { id_preparation: '1' },
      body: { quantite_recue: 100 },
      currentuser: { __id: 9 },
      ...overrides,
    } as unknown as Request;
  }

  it("406 si l'expédition n'est pas encore en route", async () => {
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(row(PreparationsCommande, { etape: 'acceptee', transaction: 'T1', id_cooperative: 5 }));
    const res = mockRes();
    await __controllerControleQualite.effectuerControle(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(ControleQualites.create).not.toHaveBeenCalled();
  });

  it('409 si déjà contrôlée', async () => {
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(row(PreparationsCommande, { etape: 'en_route', transaction: 'T1', id_cooperative: 5 }));
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(row(ControleQualites, { id: 1 }));
    const res = mockRes();
    await __controllerControleQualite.effectuerControle(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('enregistre un contrôle CONFORME (quantité suffisante, aucune anomalie) et notifie la coopérative', async () => {
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(row(PreparationsCommande, { etape: 'en_route', transaction: 'T1', id_cooperative: 5 }));
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(null);
    (Commandes.findAll as jest.Mock).mockResolvedValue([row(Commandes, { qte: 60 }), row(Commandes, { qte: 40 })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { phone: '+243800000000' }));
    (ControleQualites.create as jest.Mock).mockResolvedValue(row(ControleQualites, { id: 1 }));

    const res = mockRes();
    await __controllerControleQualite.effectuerControle(fakeReq({ body: { quantite_recue: 100 } }), res);

    expect(ControleQualites.create).toHaveBeenCalledWith(expect.objectContaining({
      quantite_attendue: 100, quantite_recue: 100, statut_conformite: 'conforme', statut_paiement: 'autorise',
    }));
    expect(Services.onSendSMS).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('enregistre un contrôle NON CONFORME avec pénalité et anomalies, paiement bloqué', async () => {
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(row(PreparationsCommande, { etape: 'en_route', transaction: 'T2', id_cooperative: 5 }));
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(null);
    (Commandes.findAll as jest.Mock).mockResolvedValue([row(Commandes, { qte: 100 })]);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { phone: '+243800000000' }));
    (ControleQualites.create as jest.Mock).mockResolvedValue(row(ControleQualites, { id: 2 }));

    const res = mockRes();
    await __controllerControleQualite.effectuerControle(fakeReq({
      body: { quantite_recue: 90, anomalies: ['Sacs humides'], penalite_montant: 5000, motif_penalite: 'Quantité manquante de 10 unités' },
    }), res);

    const payload = (ControleQualites.create as jest.Mock).mock.calls[0][0];
    expect(payload.statut_conformite).toBe('non_conforme');
    expect(payload.statut_paiement).toBe('bloque');
    expect(JSON.parse(payload.anomalies)).toEqual([{ description: 'Sacs humides', resolu: false }]);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("406 si une pénalité est appliquée sans justification (antifraude)", async () => {
    (PreparationsCommande.findOne as jest.Mock).mockResolvedValue(row(PreparationsCommande, { etape: 'en_route', transaction: 'T3', id_cooperative: 5 }));
    const res = mockRes();
    await __controllerControleQualite.effectuerControle(fakeReq({
      body: { quantite_recue: 90, penalite_montant: 5000 },
    }), res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(ControleQualites.create).not.toHaveBeenCalled();
  });
});

describe('controller.controlequalite.resoudreAnomalie', () => {
  it('débloque le paiement une fois toutes les anomalies résolues (pénalité déjà actée)', async () => {
    const controle = row(ControleQualites, {
      id: 2, statut_conformite: 'non_conforme', penalite_montant: 5000,
      anomalies: JSON.stringify([{ description: 'Sacs humides', resolu: false }]),
    });
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(controle);

    const res = mockRes();
    await __controllerControleQualite.resoudreAnomalie({ params: { id: '2', index: '0' } } as unknown as Request, res);

    expect(controle.update).toHaveBeenCalledWith(expect.objectContaining({ statut_paiement: 'autorise' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('406 si l\'index d\'anomalie est invalide', async () => {
    const controle = row(ControleQualites, { id: 2, statut_conformite: 'non_conforme', anomalies: JSON.stringify([]) });
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(controle);
    const res = mockRes();
    await __controllerControleQualite.resoudreAnomalie({ params: { id: '2', index: '0' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.controlequalite.programmerPaiement', () => {
  function fakeReq(overrides: Record<string, any> = {}) {
    return { params: { id: '2' }, body: { date_paiement_prevue: '2026-01-10T10:00:00.000Z' }, ...overrides } as unknown as Request;
  }

  it('406 si le paiement n\'est pas encore autorisé', async () => {
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(row(ControleQualites, { statut_paiement: 'bloque', transaction: 'T1', id_cooperative: 5 }));
    const res = mockRes();
    await __controllerControleQualite.programmerPaiement(fakeReq(), res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('programme le paiement, notifie la coopérative (SMS jour/heure) et l\'acheteur (SMS retrait/livraison + WhatsApp)', async () => {
    const controle = row(ControleQualites, { statut_paiement: 'autorise', transaction: 'T1', id_cooperative: 5 });
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(controle);
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(row(Cooperatives, { phone: '+243800000000' }));
    (Commandes.findOne as jest.Mock).mockResolvedValue(row(Commandes, { payament_phone: '+243811111111', type_livraison: 3 }));
    (Typelivraisons.findOne as jest.Mock).mockResolvedValue(row(Typelivraisons, { type: 'Retrait entrepôt' }));
    (Configs.findOne as jest.Mock).mockResolvedValue(row(Configs, { whatsapp_contact: '+243899999999' }));

    const res = mockRes();
    await __controllerControleQualite.programmerPaiement(fakeReq(), res);

    expect(controle.update).toHaveBeenCalledWith(expect.objectContaining({ statut_paiement: 'programme' }));
    expect(Services.onSendSMS).toHaveBeenCalledTimes(2);
    const [coopCall, buyerCall] = (Services.onSendSMS as jest.Mock).mock.calls.map(c => c[0]);
    expect(coopCall.content).toMatch(/Paiement programmé/);
    expect(buyerCall.content).toMatch(/Retrait entrepôt/);
    expect(buyerCall.content).toMatch(/\+243899999999/);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('controller.controlequalite.getByPreparation - isolation coopérative', () => {
  it('404 si aucun contrôle n\'existe', async () => {
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(null);
    const res = mockRes();
    await __controllerControleQualite.getByPreparation({ params: { id_preparation: '1' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("403 si le contrôle appartient à une autre coopérative", async () => {
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(row(ControleQualites, { id_cooperative: 7, anomalies: '[]' }));
    const res = mockRes();
    await __controllerControleQualite.getByPreparation({ params: { id_preparation: '1' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('200 pour la coopérative propriétaire', async () => {
    (ControleQualites.findOne as jest.Mock).mockResolvedValue(row(ControleQualites, { id_cooperative: 5, anomalies: '[]' }));
    const res = mockRes();
    await __controllerControleQualite.getByPreparation({ params: { id_preparation: '1' }, currentuser: { roles: [3], id_cooperative: 5 } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
