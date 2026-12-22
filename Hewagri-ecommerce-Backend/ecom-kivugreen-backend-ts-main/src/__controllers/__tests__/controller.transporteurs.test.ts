import { Request, Response } from 'express';

jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));

function mockModel(methods: Record<string, any> = {}) {
  class M { static belongsTo = jest.fn(); }
  Object.assign(M, { findOne: jest.fn(), findAndCountAll: jest.fn(), findAll: jest.fn(), create: jest.fn(), ...methods });
  return M;
}

jest.mock('../../__models/model.transporteurs', () => ({ Transporteurs: mockModel() }));
// Trajets de l'admin : le transporteur choisit et fixe seulement son prix.
jest.mock('../controller.centres', () => ({ chargerReseau: jest.fn().mockResolvedValue([{ id: 5, depart: 'Centre de Goma', arrivee: 'Bukavu', delai: 2, delai_unite: 'jour', actif: true }]) }));
jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: mockModel() }));
jest.mock('../../__models', () => ({ Users: mockModel() }));
jest.mock('../../__helpers/helper.passwords', () => ({ hashPWD: jest.fn().mockResolvedValue('hashed-pin') }));
jest.mock('../../__services/serives.all', () => ({
  Services: { onSendSMS: jest.fn().mockResolvedValue({ code: 200 }), addRoleToUser: jest.fn(({ cb }: any) => cb(undefined, { code: 200 })) },
}));

import { __controllerTransporteurs } from '../controller.transporteurs';
import { Transporteurs } from '../../__models/model.transporteurs';
import { PreparationsCommande } from '../../__models/model.preparationscommande';
import { Users } from '../../__models';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function row(data: Record<string, any>) {
  const instance: any = new (Transporteurs as any)();
  instance.toJSON = () => data;
  instance.update = jest.fn().mockResolvedValue(true);
  return instance;
}

beforeEach(() => jest.clearAllMocks());

describe('controller.transporteurs.demande (POST public "Devenir transporteur")', () => {
  it("crée une ligne 'en_attente'", async () => {
    (Transporteurs.create as jest.Mock).mockResolvedValue(row({ id: 1, statut: 'en_attente' }));
    // Pas de demande existante pour ce numéro ; une demande complète exige
    // un contact et au moins un trajet avec prix et délai (helper.partenaires).
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(null);
    const req = { body: {
      nom: 'Transco SARL', contact_nom: 'Jean Mumbere', phone: '+243825391607',
      trajets: [{ id_trajet: 5, prix: 15, unite: 'sac', devise: 'USD' }],
    } } as unknown as Request;
    const res = mockRes();

    await __controllerTransporteurs.demande(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect((Transporteurs.create as jest.Mock).mock.calls[0][0].statut).toBe('en_attente');
  });

  it('406 si le téléphone est manquant', async () => {
    const req = { body: { nom: 'Transco SARL' } } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.demande(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });
});

describe('controller.transporteurs.creerCompte (super_admin : PIN + SMS)', () => {
  it('crée le compte responsable, envoie le SMS identifiant+PIN, active le transporteur', async () => {
    const transporteur = row({ statut: 'en_attente', phone: '0810000000', nom: 'Transco SARL', id_responsable: null });
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(transporteur);
    (Users.create as jest.Mock).mockResolvedValue({ id: 70 });

    const req = { params: { idtransporteur: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.creerCompte(req, res);
    await new Promise(process.nextTick);

    expect(Users.create).toHaveBeenCalled();
    expect(Services.addRoleToUser).toHaveBeenCalledWith(expect.objectContaining({ inputs: { idroles: [8], iduser: 70 } }));
    expect(transporteur.update).toHaveBeenCalledWith(expect.objectContaining({ id_responsable: 70, statut: 'active' }));
    expect(Services.onSendSMS).toHaveBeenCalled();
    // Code PIN à 4 chiffres (connexion du site), enregistré comme PIN du compte.
    expect(Users.create).toHaveBeenCalledWith(expect.objectContaining({ pin_hash: 'hashed-pin', password: 'hashed-pin' }));
    expect((Services.onSendSMS as jest.Mock).mock.calls.at(-1)[0].content).toMatch(/code PIN \d{4}\./);
  });

  it("refuse si le transporteur n'a aucun téléphone", async () => {
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(row({ statut: 'en_attente', phone: null, id_responsable: null }));
    const req = { params: { idtransporteur: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.creerCompte(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Users.create).not.toHaveBeenCalled();
  });

  it('409 si un compte existe déjà', async () => {
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(row({ statut: 'active', phone: '0810000000', id_responsable: 42 }));
    const req = { params: { idtransporteur: '1' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.creerCompte(req, res);
    expect(res.status).toHaveBeenCalledWith(409);
  });
});

describe('controller.transporteurs.rejeter / activerDesactiver', () => {
  it('406 si la demande a déjà été traitée', async () => {
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(row({ statut: 'active' }));
    const req = { params: { idtransporteur: '1' }, body: { motif_rejet: 'x' } } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.rejeter(req, res);
    expect(res.status).toHaveBeenCalledWith(406);
  });

  it('bascule active -> inactive', async () => {
    const transporteur = row({ statut: 'active' });
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(transporteur);
    const req = { params: { idtransporteur: '1' } } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.activerDesactiver(req, res);
    expect(transporteur.update).toHaveBeenCalledWith({ statut: 'inactive' });
  });
});

describe('controller.transporteurs.mesTrajets (espace transporteur)', () => {
  it("403 si l'appelant n'est responsable d'aucun transporteur", async () => {
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(null);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.mesTrajets(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(PreparationsCommande.findAll).not.toHaveBeenCalled();
  });

  it('liste uniquement les trajets assignés à CE transporteur', async () => {
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(row({ id: 9 }));
    (PreparationsCommande.findAll as jest.Mock).mockResolvedValue([{ toJSON: () => ({ id: 1, id_transporteur: 9 }) }]);
    const req = { currentuser: { __id: 1 } } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.mesTrajets(req, res);
    expect(PreparationsCommande.findAll).toHaveBeenCalledWith({ where: { id_transporteur: 9 }, order: [['id', 'DESC']] });
  });
  it('refuse si le numéro est déjà celui d\'un autre compte -> 409, aucun compte créé', async () => {
    const transporteur = row({ statut: 'active', phone: '0810000000', nom: 'Doublon SARL', id_responsable: null });
    (Transporteurs.findOne as jest.Mock).mockResolvedValue(transporteur);
    (Users.findOne as jest.Mock).mockResolvedValueOnce({ id: 99 });
    const req = { params: { idtransporteur: '3' }, body: {} } as unknown as Request;
    const res = mockRes();
    await __controllerTransporteurs.creerCompte(req, res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(Users.create).not.toHaveBeenCalled();
  });
});
