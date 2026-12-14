jest.mock('axios');

import axios from 'axios';
import { KeccelService, normalizeMobileRDC } from '../services.keccel';

const mockedAxios = axios as unknown as jest.Mock;

beforeEach(() => {
  mockedAxios.mockReset();
});

describe('normalizeMobileRDC', () => {
  it('normalise un numéro local (0...) au format international RDC sans +', () => {
    expect(normalizeMobileRDC({ phone: '0810000000' })).toBe('243810000000');
  });

  it('normalise un numéro déjà international avec + en retirant le +', () => {
    expect(normalizeMobileRDC({ phone: '+243810000000' })).toBe('243810000000');
  });
});

describe('KeccelService.sendOtp (POST /api/v2/otp)', () => {
  it("envoie l'OTP avec le bon body/headers et retourne la reference en succès", async () => {
    mockedAxios.mockResolvedValue({ data: { status: 'success', reference: 'ref-123' } });

    const result = await KeccelService.sendOtp({ mobile: '0810000000' });

    expect(result.code).toBe(200);
    expect(result.reference).toBe('ref-123');
    const call = mockedAxios.mock.calls[0][0];
    expect(call.method).toBe('POST');
    expect(call.url).toContain('/api/v2/otp');
    expect(call.data).toEqual({ mobile: '243810000000', channel: 1 });
    expect(call.headers.Authorization).toMatch(/^Bearer /);
  });

  it("gère une réponse API sans status success", async () => {
    mockedAxios.mockResolvedValue({ data: { status: 'error', message: 'invalid mobile' } });

    const result = await KeccelService.sendOtp({ mobile: '0810000000' });

    expect(result.code).toBe(400);
    expect(result.reference).toBeUndefined();
  });

  it("gère une erreur réseau/API sans lever d'exception", async () => {
    mockedAxios.mockRejectedValue({ response: { status: 503, data: 'down' } });

    const result = await KeccelService.sendOtp({ mobile: '0810000000' });

    expect(result.code).toBe(503);
  });
});

describe('KeccelService.verifyOtp (GET /api/v2/otp/verify)', () => {
  it('valide uniquement quand status=success ET matched=yes', async () => {
    mockedAxios.mockResolvedValue({ data: { status: 'success', matched: 'yes' } });

    const result = await KeccelService.verifyOtp({ reference: 'ref-123', otp: '147258' });

    expect(result.code).toBe(200);
    expect(result.matched).toBe(true);
    const call = mockedAxios.mock.calls[0][0];
    expect(call.method).toBe('GET');
    expect(call.url).toContain('/api/v2/otp/verify');
    expect(call.params).toEqual({ reference: 'ref-123', otp: '147258' });
  });

  it('refuse quand matched=no (code ne correspond pas / expiré)', async () => {
    mockedAxios.mockResolvedValue({ data: { status: 'success', matched: 'no', message: 'expired' } });

    const result = await KeccelService.verifyOtp({ reference: 'ref-123', otp: '000000' });

    expect(result.matched).toBe(false);
    expect(result.code).toBe(401);
  });

  it('rejette une requête sans reference/otp avant même l\'appel réseau', async () => {
    const result = await KeccelService.verifyOtp({ reference: '', otp: '' });

    expect(result.matched).toBe(false);
    expect(result.code).toBe(406);
    expect(mockedAxios).not.toHaveBeenCalled();
  });

  it("gère une erreur réseau/API sans lever d'exception", async () => {
    mockedAxios.mockRejectedValue(new Error('timeout'));

    const result = await KeccelService.verifyOtp({ reference: 'ref-123', otp: '147258' });

    expect(result.matched).toBe(false);
    expect(result.code).toBe(500);
  });
});

describe('KeccelService.sendSms (POST /sms/v2/message.asp)', () => {
  it('envoie le SMS avec token/to/message/from dans le body', async () => {
    mockedAxios.mockResolvedValue({ status: 200, data: { ok: true } });

    const result = await KeccelService.sendSms({ to: '0810000000', message: 'Votre code PIN: 1234' });

    expect(result.code).toBe(200);
    const call = mockedAxios.mock.calls[0][0];
    expect(call.method).toBe('POST');
    expect(call.url).toContain('message.asp');
    expect(call.data.to).toBe('243810000000');
    expect(call.data.message).toBe('Votre code PIN: 1234');
    expect(call.data.token).toBeTruthy();
    expect(call.data.from).toBeTruthy();
  });

  it("ne lève jamais d'exception en cas d'incident réseau", async () => {
    mockedAxios.mockRejectedValue(new Error('network down'));

    const result = await KeccelService.sendSms({ to: '0810000000', message: 'test' });

    expect(result.code).toBe(500);
  });
});

describe('KeccelService.checkDeliveryStatus / checkBalance (best-effort, GET)', () => {
  it('récupère le statut de livraison (DLR)', async () => {
    mockedAxios.mockResolvedValue({ status: 200, data: { status: 'delivered' } });

    const result = await KeccelService.checkDeliveryStatus({ reference: 'ref-123' });

    expect(result.code).toBe(200);
    expect(mockedAxios.mock.calls[0][0].url).toContain('delivery.asp');
  });

  it('récupère le solde SMS', async () => {
    mockedAxios.mockResolvedValue({ status: 200, data: { balance: 100 } });

    const result = await KeccelService.checkBalance();

    expect(result.code).toBe(200);
    expect(mockedAxios.mock.calls[0][0].url).toContain('balance.asp');
  });
});
