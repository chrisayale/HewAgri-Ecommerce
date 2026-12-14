import { onValidate, produitValidator } from '../__middlewares/middleware.datavalidator'
import { __controllerProduits } from '../__controllers/controller.produits'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesProduits = express.Router()

// SECURITY: add/update/delete n'avaient aucun contrôle de rôle - n'importe
// quel utilisateur authentifié pouvait créer/modifier/supprimer un produit
// du catalogue de référence. Seul le super_admin gère ce catalogue - les
// coopératives sélectionnent parmi les produits existants (voir Appro.jsx
// côté POS mobile), elles n'en créent jamais.
__routesProduits.post('/produit/add', cooperativeIsolation.superAdminOnly, ...fileUploadMiddlewares.product, onValidate(produitValidator), __controllerProduits.add)
__routesProduits.get('/list', __controllerProduits.list)
__routesProduits.put('/produit/:idproduit', cooperativeIsolation.superAdminOnly, ...fileUploadMiddlewares.product, __controllerProduits.update)
__routesProduits.delete('/produit/:idproduit', cooperativeIsolation.superAdminOnly, __controllerProduits.delete)
