import express from 'express'
import { __controllerReversements } from '../__controllers/controller.reversements'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'

export const __routesReversements = express.Router()

// Lecture (récapitulatif + historique) : Admin (platformAdminOnly via
// super_admin bypass de ownCooperativeParam) ET POS de LA coopérative
// concernée - jamais une AUTRE coopérative.
__routesReversements.get(
    "/cooperative/:idcooperative/recapitulatif",
    cooperativeIsolation.requireManagementRole,
    cooperativeIsolation.ownCooperativeParam('idcooperative'),
    __controllerReversements.recapitulatif
)

// Déclenchement du règlement - réservé à l'Admin (KivuGreen décide quand/
// combien payer, jamais la coopérative elle-même).
__routesReversements.post(
    "/manuel",
    cooperativeIsolation.platformAdminOnly,
    ...fileUploadMiddlewares.reversementCapture,
    __controllerReversements.creerManuel
)
__routesReversements.post(
    "/automatique",
    cooperativeIsolation.platformAdminOnly,
    __controllerReversements.lancerAutomatique
)
