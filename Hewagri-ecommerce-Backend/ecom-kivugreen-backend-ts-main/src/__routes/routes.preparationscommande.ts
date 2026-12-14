import express from 'express'
import { __controllerPreparationsCommande } from '../__controllers/controller.preparationscommande'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesPreparationsCommande = express.Router()

// Côté coopérative (POS) - requireManagementRole, isolation par
// coopérative ACTIVE de l'appelant faite dans le contrôleur lui-même
// (resoudreIdCooperativeAppelant), même logique que routes.cartesmembres.ts.
__routesPreparationsCommande.get("/list", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.list)
__routesPreparationsCommande.put("/:id/accepter", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.accepter)
__routesPreparationsCommande.put("/:id/refuser", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.refuser)
__routesPreparationsCommande.put("/:id/proposerpreparation", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.proposerPreparation)
__routesPreparationsCommande.put("/:id/confirmerpret", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.confirmerPret)
__routesPreparationsCommande.put("/:id/preparertransfert", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.preparerTransfert)
__routesPreparationsCommande.put("/:id/depart", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.demarrerDepart)
__routesPreparationsCommande.get("/rappels", cooperativeIsolation.requireManagementRole, __controllerPreparationsCommande.rappels)

// Côté KivuGreen/Admin - validation du créneau de préparation proposé.
__routesPreparationsCommande.get("/admin/list", cooperativeIsolation.platformAdminOnly, __controllerPreparationsCommande.listPourAdmin)
__routesPreparationsCommande.put("/:id/validerpreparation", cooperativeIsolation.platformAdminOnly, __controllerPreparationsCommande.validerPreparation)
__routesPreparationsCommande.put("/:id/refuserpreparation", cooperativeIsolation.platformAdminOnly, __controllerPreparationsCommande.refuserPreparation)
