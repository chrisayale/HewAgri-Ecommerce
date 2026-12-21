/**
 * Services.onSendSMS (serives.all.ts) délègue désormais à Keccel
 * (services.keccel.ts) - ce test vérifie que le contrat historique (resolve
 * en succès, reject/throw en échec) attendu par les ~20 appelants existants
 * (PIN, identifiants @kivugreen.cd, proches, confirmations partenaires) est
 * préservé malgré le changement de fournisseur SMS sous-jacent.
 */
jest.mock('../../__databases/connecte', () => ({
  connect: {
    define: jest.fn(() => class {}),
    transaction: jest.fn(),
  },
}));

jest.mock('../services.keccel', () => ({ KeccelService: { sendSms: jest.fn() } }));
jest.mock('../services.whatsapp', () => ({ WhatsAppService: { envoyer: jest.fn() } }));
jest.mock('../../__models/model.configs', () => ({ Configs: { findOne: jest.fn() } }));
jest.mock('../../__models/model.smslogs', () => ({ SmsLogs: { create: jest.fn().mockResolvedValue({}) } }));

import { Services } from '../serives.all';
import { KeccelService } from '../services.keccel';
import { WhatsAppService } from '../services.whatsapp';
import { Configs } from '../../__models/model.configs';
import { SmsLogs } from '../../__models/model.smslogs';

const reglage = (canal_otp: string, canal_notifications: string) =>
  (Configs.findOne as jest.Mock).mockResolvedValue({ canal_otp, canal_notifications });

beforeEach(() => {
  (KeccelService.sendSms as jest.Mock).mockReset();
  // WhatsApp non connecté par défaut : le SMS prend le relais.
  (WhatsAppService.envoyer as jest.Mock).mockReset().mockResolvedValue({ code: 503, message: 'non connecté' });
  (SmsLogs.create as jest.Mock).mockClear();
  (Configs.findOne as jest.Mock).mockReset().mockResolvedValue(null);
  Services.oublierCanauxMessagerie();
});

describe('Services.onSendSMS (délégation à Keccel)', () => {
  it('résout avec le message envoyé quand Keccel répond succès (code 200)', async () => {
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok', data: {} });

    const result = await Services.onSendSMS({ to: '0810000000', content: 'Votre code PIN: 1234', is_flash: false });

    expect(result.code).toBe(200);
    expect(KeccelService.sendSms).toHaveBeenCalledWith({ to: '0810000000', message: 'Votre code PIN: 1234' });
  });

  it('rejette (throw) quand Keccel échoue, sans jamais planter de façon non gérée', async () => {
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 500, message: 'down', data: {} });

    await expect(
      Services.onSendSMS({ to: '0810000000', content: 'test', is_flash: false })
    ).rejects.toMatchObject({ code: 500 });
  });
});

describe('Services.onSendSMS - canaux WhatsApp / SMS réglés dans l\'administration', () => {
  it('par défaut (WhatsApp) : envoie par WhatsApp, sans SMS quand WhatsApp réussit', async () => {
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    const r = await Services.onSendSMS({ to: '+243825391607', content: 'Votre commande est prête.', is_flash: false });
    expect(r.code).toBe(200);
    expect(WhatsAppService.envoyer).toHaveBeenCalledWith({ to: '+243825391607', message: 'Votre commande est prête.' });
    expect(KeccelService.sendSms).not.toHaveBeenCalled();
    expect((SmsLogs.create as jest.Mock).mock.calls.map(c => c[0].canal)).toEqual(['whatsapp']);
  });

  it('WhatsApp en échec : le SMS prend le relais, et les deux tentatives sont journalisées', async () => {
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    await Services.onSendSMS({ to: '+243825391607', content: '482913 est votre code HewAgri', is_flash: false });
    expect(KeccelService.sendSms).toHaveBeenCalled();
    expect((SmsLogs.create as jest.Mock).mock.calls.map(c => [c[0].canal, c[0].statut_envoi])).toEqual([['whatsapp', 'echec'], ['sms', 'succes']]);
  });

  it('les codes suivent le réglage OTP, les notifications le leur', async () => {
    reglage('sms', 'whatsapp');
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });

    await Services.onSendSMS({ to: '0810000000', content: 'Ceci est votre code de vérification 123456', is_flash: false });
    expect(KeccelService.sendSms).toHaveBeenCalledTimes(1);
    expect(WhatsAppService.envoyer).not.toHaveBeenCalled();

    await Services.onSendSMS({ to: '0810000000', content: 'Votre livraison arrive demain.', is_flash: false });
    expect(WhatsAppService.envoyer).toHaveBeenCalledTimes(1);
    expect(KeccelService.sendSms).toHaveBeenCalledTimes(1);
  });

  it('« les deux » : envoie par WhatsApp ET par SMS', async () => {
    reglage('les_deux', 'les_deux');
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    await Services.onSendSMS({ to: '0810000000', content: 'Bonjour', is_flash: false });
    expect(WhatsAppService.envoyer).toHaveBeenCalledTimes(1);
    expect(KeccelService.sendSms).toHaveBeenCalledTimes(1);
  });

  it('« les deux » : réussit si un seul canal passe', async () => {
    reglage('les_deux', 'les_deux');
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 500, message: 'down' });
    (WhatsAppService.envoyer as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    await expect(Services.onSendSMS({ to: '0810000000', content: 'Bonjour', is_flash: false })).resolves.toMatchObject({ code: 200 });
  });

  it('nature explicite prioritaire sur la détection automatique', async () => {
    reglage('sms', 'whatsapp');
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    await Services.onSendSMS({ to: '0810000000', content: 'Bonjour', is_flash: false, nature: 'otp' });
    expect(KeccelService.sendSms).toHaveBeenCalled();
    expect(WhatsAppService.envoyer).not.toHaveBeenCalled();
  });

  it('réglage illisible (colonnes absentes) : WhatsApp par défaut avec secours SMS', async () => {
    (Configs.findOne as jest.Mock).mockRejectedValue(new Error("Unknown column 'canal_otp'"));
    (KeccelService.sendSms as jest.Mock).mockResolvedValue({ code: 200, message: 'ok' });
    await expect(Services.onSendSMS({ to: '0810000000', content: 'Bonjour', is_flash: false })).resolves.toMatchObject({ code: 200 });
    expect(WhatsAppService.envoyer).toHaveBeenCalled();
  });
});
