import express from 'express'
import { __controllerRetributions } from '../__controllers/controller.retributions'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'

export const __routesRetributions = express.Router()

// Caisse de rétribution membre (Coopérative -> Producteur) - réservé au
// personnel de gestion de LA coopérative du membre concerné (ou
// super_admin), jamais une autre coopérative (voir memberByUserId).
__routesRetributions.get(
    "/cooperative/:id_cooperative/synthese",
    cooperativeIsolation.requireManagementRole,
    cooperativeIsolation.ownCooperativeParam(),
    __controllerRetributions.syntheseCooperative
)

__routesRetributions.get(
    "/membre/:id_membre/recapitulatif",
    cooperativeIsolation.requireManagementRole,
    cooperativeIsolation.memberByUserId('id_membre'),
    __controllerRetributions.recapitulatif
)

__routesRetributions.post(
    "/membre/:id_membre/cash",
    cooperativeIsolation.requireManagementRole,
    cooperativeIsolation.memberByUserId('id_membre'),
    ...fileUploadMiddlewares.retributionPieces,
    __controllerRetributions.creerCash
)

__routesRetributions.post(
    "/membre/:id_membre/mobilemoney",
    cooperativeIsolation.requireManagementRole,
    cooperativeIsolation.memberByUserId('id_membre'),
    ...fileUploadMiddlewares.retributionPieces,
    __controllerRetributions.creerMobileMoney
)
