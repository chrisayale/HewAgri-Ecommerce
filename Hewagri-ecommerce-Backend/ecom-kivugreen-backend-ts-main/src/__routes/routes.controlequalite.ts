import express from 'express'
import { __controllerControleQualite } from '../__controllers/controller.controlequalite'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesControleQualite = express.Router()

// Entrepôt KivuGreen (platformAdminOnly) - l'inspection à l'arrivée et la
// programmation du paiement ne sont jamais déléguées à la coopérative.
__routesControleQualite.post(
    "/preparation/:id_preparation/controler",
    cooperativeIsolation.platformAdminOnly,
    __controllerControleQualite.effectuerControle
)
__routesControleQualite.put(
    "/:id/anomalie/:index/resoudre",
    cooperativeIsolation.platformAdminOnly,
    __controllerControleQualite.resoudreAnomalie
)
__routesControleQualite.put(
    "/:id/programmerpaiement",
    cooperativeIsolation.platformAdminOnly,
    __controllerControleQualite.programmerPaiement
)

// Lecture (POS de la coopérative concernée, isolation faite dans le
// contrôleur, ou Admin) - voir getByPreparation().
__routesControleQualite.get(
    "/preparation/:id_preparation",
    cooperativeIsolation.requireManagementRole,
    __controllerControleQualite.getByPreparation
)
