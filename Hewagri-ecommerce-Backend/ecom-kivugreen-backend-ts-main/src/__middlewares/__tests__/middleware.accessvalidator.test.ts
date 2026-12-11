import express, { Express } from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import base64 from 'base-64';
import { accessValidator } from '../middleware.accessvalidator';
import { tries } from '../middleware.cookies';

/**
 * Regression tests for the two authentication bypasses found in the audit:
 *
 * 1. The mobile header (x-ecommerce-mobkgreen-api) used to only *decode*
 *    the JWT (jwtDecode) without verifying its signature, so anyone could
 *    forge a token (e.g. {roles:[1]}) and get through as super_admin.
 * 2. Any URL containing the substring "by/" skipped authentication
 *    entirely, which unintentionally exposed routes like
 *    /parcelles/byuser/:id_user and /stocks/byuser/historiques/:id.
 */

const WEB_HEADER = process.env.APP_CONNEXIONTOAPPWEB as string;
const MOB_HEADER = process.env.APP_CONNEXIONTOAPPMOB as string;
const REAL_SECRET = process.env.APP_APAPPACCESKEY as string;

// Mirrors the app's own encoding: jwt.sign(...) then base64-encode 3 times
// (see onSignin/onDecodeJWT in middleware.cookies.ts).
function encodeToken(payload: object, secret: string): string {
  const signed = jwt.sign(payload, secret, { jwtid: '993' });
  let tr = signed;
  for (let i = 0; i < tries; i++) tr = base64.encode(tr);
  return tr;
}

function buildApp(): Express {
  const app = express();
  app.use(accessValidator);
  app.get('/api/credits/list', (req, res) => {
    res.status(200).json({ currentuser: (req as any).currentuser || null });
  });
  app.get('/api/parcelles/byuser/5', (req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get('/api/territoires/list/by/3', (req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe('accessValidator - mobile header', () => {
  it('rejects a forged token (wrong signing secret) sent on the mobile header', async () => {
    const forged = encodeToken({ id: 1, roles: [1], id_cooperative: 1 }, 'not-the-real-secret');
    const res = await request(buildApp())
      .get('/api/credits/list')
      .set(MOB_HEADER, `Bearer ${forged}`);

    expect(res.status).toBe(401);
  });

  it('accepts a correctly signed token sent on the mobile header', async () => {
    const valid = encodeToken({ id: 1, roles: [2], id_cooperative: 7 }, REAL_SECRET);
    const res = await request(buildApp())
      .get('/api/credits/list')
      .set(MOB_HEADER, `Bearer ${valid}`);

    expect(res.status).toBe(200);
    expect(res.body.currentuser.id_cooperative).toBe(7);
  });
});

describe('accessValidator - web header', () => {
  it('rejects a forged token (wrong signing secret) on the web Authorization header', async () => {
    const forged = encodeToken({ id: 1, roles: [1] }, 'not-the-real-secret');
    const res = await request(buildApp())
      .get('/api/credits/list')
      .set(WEB_HEADER, `Bearer ${forged}`);

    expect(res.status).toBe(401);
  });

  it('accepts a correctly signed token on the web Authorization header', async () => {
    const valid = encodeToken({ id: 1, roles: [2], id_cooperative: 7 }, REAL_SECRET);
    const res = await request(buildApp())
      .get('/api/credits/list')
      .set(WEB_HEADER, `Bearer ${valid}`);

    expect(res.status).toBe(200);
    expect(res.body.currentuser.id_cooperative).toBe(7);
  });
});

describe('accessValidator - "by/" bypass removal', () => {
  it('still requires auth on /parcelles/byuser/:id_user (was unintentionally public)', async () => {
    const res = await request(buildApp()).get('/api/parcelles/byuser/5');
    expect(res.status).toBe(401);
  });

  it('keeps /territoires/list/by/:id public (normalizes to the whitelisted /list entry)', async () => {
    const res = await request(buildApp()).get('/api/territoires/list/by/3');
    expect(res.status).toBe(200);
  });
});
