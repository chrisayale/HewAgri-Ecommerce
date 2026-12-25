jest.mock('../../__models/model.cooperatives', () => ({ Cooperatives: { findOne: jest.fn(), findAll: jest.fn() } }));
import express, { Express } from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import base64 from 'base-64';
import { Cooperatives } from '../../__models/model.cooperatives';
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
  app.get('/api/stocks/list', (req, res) => {
    res.status(200).json({ currentuser: (req as any).currentuser || null });
  });
  app.get('/api/parcelles/byuser/5', (req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get('/api/territoires/list/by/3', (req, res) => {
    res.status(200).json({ ok: true });
  });
  // Montées SANS préfixe /api, car ce harnais de test monte accessValidator
  // avec `app.use(accessValidator)` (sans préfixe de chemin), donc req.url
  // n'est PAS tronqué ici comme il le serait en prod par
  // `app.use('/api', accessValidator, routes)` (voir middleware.cookies.ts
  // isOptionalAuthRoute/isMarketplaceRoute, qui matchent des chemins SANS
  // /api) - les routes /api/... ci-dessus passent par exludedRoutes qui a,
  // lui, des entrées dupliquées avec et sans /api pour cette même raison.
  app.post('/marketplace/command', (req, res) => {
    res.status(200).json({ currentuser: (req as any).currentuser || null });
  });
  app.post('/commandes/commande/add', (req, res) => {
    res.status(200).json({ currentuser: (req as any).currentuser || null });
  });
  app.get('/commandes/list/bytransaction/:id', (req, res) => {
    res.status(200).json({ currentuser: (req as any).currentuser || null });
  });
  return app;
}

const statut = (id: number, valeur: string) => ({ toJSON: () => ({ id, statut: valeur }) });
beforeEach(() => {
  (Cooperatives.findOne as jest.Mock).mockReset().mockResolvedValue(statut(7, 'active'));
  (Cooperatives.findAll as jest.Mock).mockReset().mockResolvedValue([]);
});

describe('accessValidator - coopérative désactivée', () => {
  const lire = (payload: object, header = WEB_HEADER) => request(buildApp()).get('/api/stocks/list').set(header, `Bearer ${encodeToken(payload, REAL_SECRET)}`);

  it.each([['site et administration', WEB_HEADER], ['POS', MOB_HEADER]])('jeton émis avant la désactivation : refusé (%s)', async (_n, header) => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(statut(7, 'inactive'));
    const res = await lire({ __id: null, roles: [3], id_cooperative: 7 }, header);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toMatch(/désactivée/);
  });
  it('jeton sans coopérative (site, banque) : refusé aussi', async () => {
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([statut(7, 'inactive')]);
    expect((await lire({ __id: 4, roles: [3] })).status).toBe(403);
  });
  it('une autre coopérative active : rattachée', async () => {
    (Cooperatives.findAll as jest.Mock).mockResolvedValue([statut(7, 'inactive'), statut(8, 'active')]);
    expect((await lire({ __id: 4, roles: [3] })).body.currentuser.id_cooperative).toBe(8);
  });
  it('administrateur : garde son accès, sans la coopérative', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(statut(7, 'inactive'));
    const res = await lire({ __id: 1, roles: [1], id_cooperative: 7 });
    expect(res.status).toBe(200);
    expect(res.body.currentuser.id_cooperative).toBeUndefined();
  });
  it('page publique : reste ouverte, sans la coopérative', async () => {
    (Cooperatives.findOne as jest.Mock).mockResolvedValue(statut(7, 'inactive'));
    const res = await request(buildApp()).post('/marketplace/command').set(WEB_HEADER, `Bearer ${encodeToken({ __id: 4, roles: [3], id_cooperative: 7 }, REAL_SECRET)}`).send({});
    expect(res.status).toBe(200);
    expect(res.body.currentuser.id_cooperative).toBeUndefined();
  });
  it('client ou banque : aucune lecture de coopérative', async () => {
    expect((await lire({ __id: 9, roles: [5] })).status).toBe(200);
    expect((await lire({ __id: 9, roles: [6] })).status).toBe(200);
    expect(Cooperatives.findOne).not.toHaveBeenCalled();
    expect(Cooperatives.findAll).not.toHaveBeenCalled();
  });
  it('statut illisible : on ne laisse pas passer', async () => {
    (Cooperatives.findOne as jest.Mock).mockRejectedValue(new Error('base coupée'));
    expect((await lire({ __id: 4, roles: [3], id_cooperative: 7 })).status).toBe(503);
  });
});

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

describe('accessValidator - optional-auth routes (guest checkout)', () => {
  it('lets a guest (no auth header at all) place a marketplace order', async () => {
    const res = await request(buildApp())
      .post('/marketplace/command')
      .send({ items: [], type_livraison: 1 });

    expect(res.status).toBe(200);
    expect(res.body.currentuser).toBeNull();
  });

  it('lets a guest add a commande via /commandes/commande/add', async () => {
    const res = await request(buildApp())
      .post('/commandes/commande/add')
      .send({ items: [], type_livraison: 1 });

    expect(res.status).toBe(200);
    expect(res.body.currentuser).toBeNull();
  });

  it('decodes a valid token on /marketplace/command (achat avec un compte existant)', async () => {
    const valid = encodeToken({ id: 1, roles: [4], id_cooperative: 7 }, REAL_SECRET);
    const res = await request(buildApp())
      .post('/marketplace/command')
      .set(WEB_HEADER, `Bearer ${valid}`)
      .send({ items: [], type_livraison: 1 });

    expect(res.status).toBe(200);
    expect(res.body.currentuser.id_cooperative).toBe(7);
  });

  it('rejects an invalid/expired token on /marketplace/command instead of silently falling back to guest', async () => {
    const forged = encodeToken({ id: 1, roles: [1] }, 'not-the-real-secret');
    const res = await request(buildApp())
      .post('/marketplace/command')
      .set(WEB_HEADER, `Bearer ${forged}`)
      .send({ items: [], type_livraison: 1 });

    expect(res.status).toBe(401);
  });

  it('does NOT truncate /commandes/list/bytransaction/:id down to /commandes/list, and allows a guest to track by reference', async () => {
    const res = await request(buildApp()).get('/commandes/list/bytransaction/1234567890123');

    expect(res.status).toBe(200);
    expect(res.body.currentuser).toBeNull();
  });
});

describe('accessValidator - /stocks/list lit le jeton', () => {
  // listFilter (cooperativeIsolation) a besoin de currentuser : quand la route
  // était dans exludedRoutes, le jeton n'était jamais lu et la liste
  // répondait 403 à tout le monde, super_admin compris.
  it('transmet le super_admin authentifié à la route (query string comprise)', async () => {
    const valid = encodeToken({ id: 1, roles: [1] }, REAL_SECRET);
    const res = await request(buildApp())
      .get('/api/stocks/list?page=1')
      .set(WEB_HEADER, `Bearer ${valid}`);
    expect(res.status).toBe(200);
    expect(res.body.currentuser.roles).toEqual([1]);
  });

  it('exige une authentification (plus de route publique)', async () => {
    const res = await request(buildApp()).get('/api/stocks/list?page=1');
    expect(res.status).toBe(401);
  });
});
