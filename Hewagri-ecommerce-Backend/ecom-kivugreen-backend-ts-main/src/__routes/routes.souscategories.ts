import { __controllerSouscategories } from '../__controllers/controller.souscategories'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesSouscategories = express.Router()

// SECURITY: aucun contrôle de rôle - réservé au super_admin, même logique
// que routes.produits.ts/routes.categories.ts.
__routesSouscategories.get('/list', __controllerSouscategories.list)
__routesSouscategories.post('/souscategorie/add', cooperativeIsolation.superAdminOnly, __controllerSouscategories.add)
__routesSouscategories.put('/souscategorie/:id', cooperativeIsolation.superAdminOnly, __controllerSouscategories.update)
__routesSouscategories.delete('/souscategorie/:id', cooperativeIsolation.superAdminOnly, __controllerSouscategories.delete)
