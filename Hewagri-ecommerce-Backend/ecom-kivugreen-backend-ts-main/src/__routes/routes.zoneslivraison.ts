import express from 'express'
import { __controllerZonesLivraison } from '../__controllers/controller.zoneslivraison'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesZonesLivraison = express.Router()

// Public (panier e-commerce, voir middleware.cookies.ts isOptionalAuthRoute).
__routesZonesLivraison.get('/', __controllerZonesLivraison.listePublique)
__routesZonesLivraison.get('/lieux', __controllerZonesLivraison.lieux)
// Tarifs transport : super_admin / admin plateforme uniquement.
__routesZonesLivraison.get('/admin/list', cooperativeIsolation.platformAdminOnly, __controllerZonesLivraison.listeAdmin)
__routesZonesLivraison.post('/zone', cooperativeIsolation.platformAdminOnly, __controllerZonesLivraison.ajouter)
__routesZonesLivraison.put('/zone/:id', cooperativeIsolation.platformAdminOnly, __controllerZonesLivraison.modifier)
__routesZonesLivraison.delete('/zone/:id', cooperativeIsolation.platformAdminOnly, __controllerZonesLivraison.supprimer)
