import { Request, Response } from 'express';

jest.mock('../../__models/model.configs', () => ({ Configs: { upsert: jest.fn(), findOne: jest.fn(), create: jest.fn() } }));
jest.mock('../../__services/services.whatsapp', () => ({ WhatsAppService: { statut: jest.fn(), connecter: jest.fn(), deconnecter: jest.fn(), envoyer: jest.fn() } }));
jest.mock('../../__services/serives.all', () => ({
  Services: {
    enregistrerAudit: jest.fn().mockResolvedValue(undefined),
    lireCanauxMessagerie: jest.fn().mockResolvedValue({ canal_otp: 'whatsapp', canal_notifications: 'whatsapp' }),
    oublierCanauxMessagerie: jest.fn(),
  },
}));

import { __controllerConfigs } from '../controller.configs';
import { Configs } from '../../__models/model.configs';
import { WhatsAppService } from '../../__services/services.whatsapp';
import { Services } from '../../__services/serives.all';

function mockRes(): Response {
  const res: any = {};
  res.setHeader = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

describe('controller.configs.add - prix_carte_cooperative (distinct de prix_carte_membre)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('transmet prix_carte_cooperative à Configs.upsert quand fourni, sans toucher prix_carte_membre', async () => {
    (Configs.upsert as jest.Mock).mockResolvedValue([{ id: 1 }]);

    const req = { body: { taux_change: 2800, commission_price: 2.5, prix_carte_cooperative: 15000 } } as unknown as Request;
    const res = mockRes();
    await __controllerConfigs.add(req, res);

    const payload = (Configs.upsert as jest.Mock).mock.calls[0][0];
    expect(payload.prix_carte_cooperative).toBe(15000);
    expect(payload.prix_carte_membre).toBeUndefined();
  });

  it('garde prix_carte_cooperative inchangé (omis de upsert) quand non fourni', async () => {
    (Configs.upsert as jest.Mock).mockResolvedValue([{ id: 1 }]);

    const req = { body: { taux_change: 2800, commission_price: 2.5 } } as unknown as Request;
    const res = mockRes();
    await __controllerConfigs.add(req, res);

    const payload = (Configs.upsert as jest.Mock).mock.calls[0][0];
    expect(payload).not.toHaveProperty('prix_carte_cooperative');
  });
});

describe('controller.configs - OTP et notifications (WhatsApp / SMS)', () => {
  beforeEach(() => jest.clearAllMocks());
  const corps = (res: Response) => (res.json as jest.Mock).mock.calls[0][0].data;

  it('refuse un canal inconnu, sans rien enregistrer', async () => {
    const res = mockRes();
    await __controllerConfigs.modifierMessagerie({ body: { canal_otp: 'telegram', canal_notifications: 'sms' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(406);
    expect(Configs.findOne).not.toHaveBeenCalled();
  });

  it('enregistre les deux canaux, vide le cache et trace la modification', async () => {
    const config: any = { update: jest.fn().mockResolvedValue(true), toJSON: () => ({ id: 1 }) };
    (Configs.findOne as jest.Mock).mockResolvedValue(config);
    const res = mockRes();
    await __controllerConfigs.modifierMessagerie({ body: { canal_otp: 'les_deux', canal_notifications: 'sms' }, currentuser: { __id: 1, roles: [1] } } as unknown as Request, res);
    expect(config.update).toHaveBeenCalledWith({ canal_otp: 'les_deux', canal_notifications: 'sms' });
    expect(Services.oublierCanauxMessagerie).toHaveBeenCalled();
    expect(Services.enregistrerAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'modification_canaux_messagerie' }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('renvoie le réglage et l\'état du numéro WhatsApp', async () => {
    (WhatsAppService.statut as jest.Mock).mockResolvedValue({ etat: 'connecte', numero: '+243825391607' });
    const res = mockRes();
    await __controllerConfigs.messagerie({} as Request, res);
    expect(corps(res)).toMatchObject({ canal_otp: 'whatsapp', whatsapp: { etat: 'connecte', numero: '+243825391607' } });
  });

  it('connexion : 503 si le service WhatsApp n\'est pas installé', async () => {
    (WhatsAppService.connecter as jest.Mock).mockResolvedValue({ etat: 'indisponible', erreur: 'Service WhatsApp injoignable.' });
    const res = mockRes();
    await __controllerConfigs.connecterWhatsApp({ currentuser: { __id: 1, roles: [1] } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('test : envoie par WhatsApp uniquement, au numéro saisi', async () => {
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    const res = mockRes();
    await __controllerConfigs.testerWhatsApp({ body: { telephone: '0825391607' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect((WhatsAppService.envoyer as jest.Mock).mock.calls[0][0].to).toMatch(/825391607$/);
  });

  it('test : 404 avec un message clair si le numéro n\'a pas WhatsApp', async () => {
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 404, message: "ce numéro n'utilise pas WhatsApp" });
    const res = mockRes();
    await __controllerConfigs.testerWhatsApp({ body: { telephone: '0825391607' } } as unknown as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(corps(res).message).toMatch(/WhatsApp/);
  });
});

describe('controller.configs - mode maintenance du site', () => {
  beforeEach(() => jest.clearAllMocks());
  const corps = (res: Response) => (res.json as jest.Mock).mock.calls[0][0].data;
  const ligne = (valeurs: any) => {
    const l: any = { ...valeurs };
    l.toJSON = () => ({ ...valeurs });
    l.update = jest.fn(async (champs: any) => { Object.assign(valeurs, champs); return l; });
    return l;
  };

  it('lecture publique : renvoie seulement l’état et les textes, avec les textes par défaut, sans cache', async () => {
    (Configs.findOne as jest.Mock).mockResolvedValue(ligne({ id: 1, taux_change: 2800, commission_price: 2.5, maintenance_active: false }));
    const res = mockRes();
    await __controllerConfigs.maintenance({} as Request, res);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    const d = corps(res);
    expect(d.active).toBe(false);
    expect(d.titre).toBeTruthy();
    expect(d.message).toBeTruthy();
    expect(d).not.toHaveProperty('taux_change');
    expect(d).not.toHaveProperty('commission_price');
  });

  it('active la maintenance : enregistre textes, retour prévu, date d’activation et trace l’audit', async () => {
    const l = ligne({ id: 1, maintenance_active: false });
    (Configs.findOne as jest.Mock).mockResolvedValue(l);
    const res = mockRes();
    await __controllerConfigs.modifierMaintenance({ body: { active: true, titre: '  Mise à jour  ', message: 'Retour à 14 h', fin: '2026-12-22T14:00:00.000Z' }, currentuser: { __id: 7, roles: ['super_admin'] } } as unknown as Request, res);
    const champs = l.update.mock.calls[0][0];
    expect(champs.maintenance_active).toBe(true);
    expect(champs.maintenance_titre).toBe('Mise à jour');
    expect(champs.maintenance_fin).toEqual(new Date('2026-12-22T14:00:00.000Z'));
    expect(champs.maintenance_depuis).toBeInstanceOf(Date);
    expect(corps(res).active).toBe(true);
    expect((Services.enregistrerAudit as jest.Mock).mock.calls[0][0].action).toBe('activation_maintenance');
  });

  it('garde la date d’activation d’origine quand on modifie le message pendant la maintenance', async () => {
    const depuis = new Date('2026-12-22T08:00:00.000Z');
    const l = ligne({ id: 1, maintenance_active: true, maintenance_depuis: depuis });
    (Configs.findOne as jest.Mock).mockResolvedValue(l);
    const res = mockRes();
    await __controllerConfigs.modifierMaintenance({ body: { active: true, message: 'Encore 10 minutes' } } as unknown as Request, res);
    expect(l.update.mock.calls[0][0].maintenance_depuis).toBe(depuis);
    expect((Services.enregistrerAudit as jest.Mock).mock.calls[0][0].action).toBe('modification_maintenance');
  });

  it('désactive la maintenance et efface la date d’activation', async () => {
    const l = ligne({ id: 1, maintenance_active: true, maintenance_depuis: new Date() });
    (Configs.findOne as jest.Mock).mockResolvedValue(l);
    const res = mockRes();
    await __controllerConfigs.modifierMaintenance({ body: { active: false } } as unknown as Request, res);
    expect(l.update.mock.calls[0][0]).toMatchObject({ maintenance_active: false, maintenance_depuis: null });
    expect((Services.enregistrerAudit as jest.Mock).mock.calls[0][0].action).toBe('desactivation_maintenance');
  });

  it('refuse une requête sans état, un titre trop long ou une date invalide, sans rien enregistrer', async () => {
    for (const body of [{}, { active: 'oui' }, { active: true, titre: 'x'.repeat(121) }, { active: true, fin: 'demain' }]) {
      const res = mockRes();
      await __controllerConfigs.modifierMaintenance({ body } as unknown as Request, res);
      expect(res.status).toHaveBeenCalledWith(406);
    }
    expect(Configs.findOne).not.toHaveBeenCalled();
  });
});

describe('routes de la maintenance - authentification', () => {
  it('la modification passe par un chemin authentifié (jamais dans exludedRoutes), la lecture reste publique', () => {
    // exludedRoutes ignore la méthode HTTP : un PUT sur un chemin exclu
    // arriverait sans currentuser et serait toujours refusé par superAdminOnly.
    const { exludedRoutes } = jest.requireActual('../../__middlewares/middleware.cookies');
    expect(exludedRoutes).toContain('/api/configurations/maintenance');
    expect(exludedRoutes).not.toContain('/api/configurations/maintenance/reglage');
    const { __routesConfigurations } = jest.requireActual('../../__routes/routes.configurations');
    const routes = __routesConfigurations.stack.filter((l: any) => l.route).map((l: any) => `${Object.keys(l.route.methods)[0]} ${l.route.path}`);
    expect(routes).toContain('get /maintenance');
    expect(routes).toContain('put /maintenance/reglage');
    expect(routes).not.toContain('put /maintenance');
  });
});
