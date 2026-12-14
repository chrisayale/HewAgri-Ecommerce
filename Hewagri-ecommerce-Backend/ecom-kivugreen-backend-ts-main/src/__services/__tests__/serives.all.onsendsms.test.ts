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

import { Services } from '../serives.all';
import { KeccelService } from '../services.keccel';

beforeEach(() => {
  (KeccelService.sendSms as jest.Mock).mockReset();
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
