import { __controllerCategories } from '../__controllers/controller.categories'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesCategories = express.Router()

// SECURITY: aucun contrôle de rôle - réservé au super_admin, même logique
// que routes.produits.ts.
__routesCategories.get('/list', __controllerCategories.list)
__routesCategories.post('/categorie/add', cooperativeIsolation.superAdminOnly, __controllerCategories.add)
__routesCategories.put('/categorie/:id', cooperativeIsolation.superAdminOnly, __controllerCategories.update)
__routesCategories.delete('/categorie/:id', cooperativeIsolation.superAdminOnly, __controllerCategories.delete)
