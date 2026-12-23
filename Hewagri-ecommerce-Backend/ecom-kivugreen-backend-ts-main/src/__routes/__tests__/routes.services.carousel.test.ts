/**
 * Bannières de la page d'accueil (routes.services.ts) :
 * - ajout / modification / suppression réservés à l'admin plateforme
 *   (auparavant ouverts à tout utilisateur connecté) ;
 * - la modification lit un formulaire multipart (auparavant refusée :
 *   corps vide) et ne modifie que titre, sous-titre et description.
 */
import express from 'express';
import request from 'supertest';

const update = jest.fn().mockResolvedValue(undefined);
jest.mock('../../__databases/connecte', () => ({
  connect: { define: jest.fn(() => class {}) },
}));
jest.mock('../../__models/model.carousel', () => {
  class Carousels { update = update; destroy = jest.fn().mockResolvedValue(undefined); static findOne = jest.fn(); static findAll = jest.fn().mockResolvedValue([]); }
  return { Carousels };
});
jest.mock('../../__services/services.images', () => ({
  ServiceImage: { onUploadImage: jest.fn(({ callBack }) => callBack(undefined, { code: 200, data: { fullpath: '__assets/as_assets/carousel-test.png' } })) },
}));
jest.mock('../../__services/serives.all', () => ({ Services: {} }));

import { Carousels } from '../../__models/model.carousel';
import { __routesServices } from '../routes.services';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const brut = req.header('x-test-currentuser');
    (req as any).currentuser = brut ? JSON.parse(brut) : undefined;
    next();
  });
  app.use('/services', __routesServices);
  return app;
}
const admin = JSON.stringify({ __id: 1, roles: [1] });
const client = JSON.stringify({ __id: 9, roles: [5] });

beforeEach(() => {
  update.mockClear();
  (Carousels as any).findOne.mockResolvedValue(new (Carousels as any)());
});

describe('routes.services.ts - bannières', () => {
  it('403 pour un client qui tente de modifier', async () => {
    const res = await request(buildApp()).put('/services/carousel/1').set('x-test-currentuser', client).field('title', 'Pirate');
    expect(res.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it('403 pour un client qui tente de supprimer', async () => {
    const res = await request(buildApp()).delete('/services/carousel/1').set('x-test-currentuser', client);
    expect(res.status).toBe(403);
  });

  it('modifie le texte (multipart, sans image) pour un admin, champs filtrés', async () => {
    const res = await request(buildApp()).put('/services/carousel/1').set('x-test-currentuser', admin)
      .field('title', ' Récolte 2027 ').field('sub_title', 'Les meilleurs produits').field('status', '0');
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ title: 'Récolte 2027', sub_title: 'Les meilleurs produits' });
  });

  it("remplace l'image quand un fichier est joint", async () => {
    const res = await request(buildApp()).put('/services/carousel/1').set('x-test-currentuser', admin)
      .attach('carousel', Buffer.from('png'), { filename: 'b.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ carousel: '__assets/as_assets/carousel-test.png' });
  });

  it('refuse un titre vide et un fichier qui n\'est pas une image', async () => {
    const vide = await request(buildApp()).put('/services/carousel/1').set('x-test-currentuser', admin).field('title', '  ');
    expect(vide.status).toBe(406);
    const pdf = await request(buildApp()).put('/services/carousel/1').set('x-test-currentuser', admin)
      .attach('carousel', Buffer.from('%PDF'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(pdf.status).toBe(406);
    expect(update).not.toHaveBeenCalled();
  });
});
