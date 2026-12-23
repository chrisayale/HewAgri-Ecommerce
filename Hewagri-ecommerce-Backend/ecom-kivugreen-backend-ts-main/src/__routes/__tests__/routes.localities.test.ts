/**
 * Localités & GPS (routes.localities.ts) :
 * - l'import (qui réécrit la géographie du pays) est réservé à l'admin
 *   plateforme ; la lecture (statistiques, hiérarchie) reste ouverte aux
 *   comptes connectés, car les formulaires d'identification s'en servent ;
 * - /status renvoie aussi la couverture GPS, le détail par province et la
 *   date de dernière mise à jour ;
 * - /hierarchy?sans_villages=1 ne charge pas tous les villages d'une province.
 */
import express from 'express';
import request from 'supertest';

const query = jest.fn();
jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}), query: (...a: any[]) => query(...a) } }));
const modele = () => ({ count: jest.fn().mockResolvedValue(0), findAll: jest.fn().mockResolvedValue([]) });
jest.mock('../../__models/model.pays', () => ({ Pays: modele() }));
jest.mock('../../__models/model.provinces', () => ({ Provinces: modele() }));
jest.mock('../../__models/model.territoires', () => ({ Territoires: modele() }));
jest.mock('../../__models/model.chefferies', () => ({ Chefferies: modele() }));
jest.mock('../../__models/model.groupements', () => ({ Groupements: modele() }));
jest.mock('../../__models/model.villages', () => ({ Villages: modele() }));

import { Provinces } from '../../__models/model.provinces';
import { Territoires } from '../../__models/model.territoires';
import { Villages } from '../../__models/model.villages';
import router from '../routes.localities';

function buildApp() {
  const app = express();
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/localities', router);
  return app;
}
const admin = JSON.stringify({ __id: 1, roles: [1] });
const client = JSON.stringify({ __id: 9, roles: [5] });

beforeEach(() => {
  query.mockReset();
  (Provinces as any).count.mockResolvedValue(2);
  (Villages as any).count.mockResolvedValue(10);
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM __tbl_ecom_provinces p')) return [{ id: 3, province: 'Nord-Kivu', code: 'NK', territoires: '6', villages: '10', villages_gps: '4' }];
    if (sql.includes('__tbl_ecom_villages')) return [{ n: '4', maj: '2026-12-20T08:00:00.000Z' }];
    return [{ n: null, maj: null }];
  });
});

describe('routes.localities.ts', () => {
  it("403 pour un client qui tente d'importer", async () => {
    const r1 = await request(buildApp()).post('/localities/import').set('x-test-currentuser', client).attach('file', Buffer.from('a,b'), 'l.csv');
    const r2 = await request(buildApp()).post('/localities/import-async').set('x-test-currentuser', client).attach('file', Buffer.from('a,b'), 'l.csv');
    const r3 = await request(buildApp()).get('/localities/import-status/abc').set('x-test-currentuser', client);
    expect([r1.status, r2.status, r3.status]).toEqual([403, 403, 403]);
  });

  it('statistiques : compteurs, couverture GPS, détail par province, dernière mise à jour', async () => {
    const res = await request(buildApp()).get('/localities/status').set('x-test-currentuser', client);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      provinces: 2, villages: 10,
      gps: { villages: 4, provinces: 0 },
      derniere_maj: '2026-12-20T08:00:00.000Z',
      par_province: [{ id: 3, province: 'Nord-Kivu', code: 'NK', territoires: 6, villages: 10, villages_gps: 4 }],
    });
  });

  it('hiérarchie : sans_villages=1 ne charge que le niveau suivant', async () => {
    await request(buildApp()).get('/localities/hierarchy?idprovince=3&sans_villages=1').set('x-test-currentuser', admin);
    expect((Territoires as any).findAll).toHaveBeenCalled();
    expect((Villages as any).findAll).not.toHaveBeenCalled();
    await request(buildApp()).get('/localities/hierarchy?idprovince=3').set('x-test-currentuser', admin);
    expect((Villages as any).findAll).toHaveBeenCalledTimes(1);
  });
});
