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
