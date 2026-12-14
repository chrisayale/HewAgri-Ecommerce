import express from 'express'
import { __controllerFraisTransfert } from '../__controllers/controller.fraistransfert'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesFraisTransfert = express.Router()

// Configuré par le super_admin après création de la coopérative - jamais
// la coopérative elle-même (voir cooperativeIsolation.platformAdminOnly).
__routesFraisTransfert.get("/cooperative/:idcooperative", cooperativeIsolation.platformAdminOnly, __controllerFraisTransfert.lister)
__routesFraisTransfert.put("/cooperative/:idcooperative/produit/:idproduit", cooperativeIsolation.platformAdminOnly, __controllerFraisTransfert.configurer)
