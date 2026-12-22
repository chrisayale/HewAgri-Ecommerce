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

// Mode maintenance du site public : lecture publique (le site la consulte
// sans être connecté, voir middleware.cookies.ts exludedRoutes),
// modification réservée au super_admin. La modification a son propre
// chemin : exludedRoutes ignore la méthode HTTP, un PUT sur
// /maintenance passerait donc sans que le jeton soit lu (currentuser vide,
// refus systématique par superAdminOnly).
__routesConfigurations.get("/maintenance", __controllerConfigs.maintenance)
__routesConfigurations.put("/maintenance/reglage", cooperativeIsolation.superAdminOnly, __controllerConfigs.modifierMaintenance)

// OTP et notifications : canal WhatsApp / SMS / les deux, et connexion du
// numéro WhatsApp (service whatsmeow) - super_admin uniquement.
__routesConfigurations.get("/messagerie", cooperativeIsolation.superAdminOnly, __controllerConfigs.messagerie)
__routesConfigurations.put("/messagerie", cooperativeIsolation.superAdminOnly, __controllerConfigs.modifierMessagerie)
__routesConfigurations.post("/messagerie/whatsapp/connecter", cooperativeIsolation.superAdminOnly, __controllerConfigs.connecterWhatsApp)
__routesConfigurations.post("/messagerie/whatsapp/deconnecter", cooperativeIsolation.superAdminOnly, __controllerConfigs.deconnecterWhatsApp)
__routesConfigurations.post("/messagerie/whatsapp/test", cooperativeIsolation.superAdminOnly, __controllerConfigs.testerWhatsApp)