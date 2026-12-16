import express from 'express'
import { __controllerEmballages } from '../__controllers/controller.emballages'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'

export const __routesEmballages = express.Router()

// Public (fiche produit e-commerce, voir middleware.cookies.ts isOptionalAuthRoute).
__routesEmballages.get('/', __controllerEmballages.listePublique)
// Catalogue : super_admin / admin plateforme uniquement.
__routesEmballages.get('/admin/list', cooperativeIsolation.platformAdminOnly, __controllerEmballages.listeAdmin)
__routesEmballages.post('/emballage', cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.product, __controllerEmballages.ajouter)
__routesEmballages.put('/emballage/:id', cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.product, __controllerEmballages.modifier)
__routesEmballages.delete('/emballage/:id', cooperativeIsolation.platformAdminOnly, __controllerEmballages.supprimer)
