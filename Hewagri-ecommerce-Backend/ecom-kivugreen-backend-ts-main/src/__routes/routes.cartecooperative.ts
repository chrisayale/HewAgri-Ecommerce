import express from 'express'
import { __controllerCarteCooperative } from '../__controllers/controller.cartecooperative'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesCarteCooperative = express.Router()

// Carte coopérative PVC (achat payant, 1 an de validité) - requireManagementRole
// car cela engage un paiement FlexPay, même logique que
// routes.cartesmembres.ts. L'isolation par coopérative ACTIVE de l'appelant
// est faite dans le contrôleur lui-même (resoudreIdCooperativeAppelant).
__routesCarteCooperative.get("/statut", cooperativeIsolation.requireManagementRole, __controllerCarteCooperative.statut)
__routesCarteCooperative.post("/commander", cooperativeIsolation.requireManagementRole, __controllerCarteCooperative.commander)
__routesCarteCooperative.get("/verifierpaiement", cooperativeIsolation.requireManagementRole, __controllerCarteCooperative.verifierPaiement)
