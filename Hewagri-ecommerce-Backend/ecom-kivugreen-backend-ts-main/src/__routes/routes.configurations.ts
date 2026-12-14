import { __controllerConfigs } from '../__controllers/controller.configs'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesConfigurations = express.Router()

// SECURITY : cette route n'avait AUCUN contrôle de rôle - n'importe quel
// utilisateur authentifié (y compris un manager/agent de coopérative)
// pouvait modifier commission_price, le taux de commission KivuGreen-HewAgri
// appliqué à TOUTE la plateforme. Réservé au super_admin.
__routesConfigurations.put("/configuration", cooperativeIsolation.superAdminOnly, __controllerConfigs.add)
__routesConfigurations.get("/get", __controllerConfigs.get)