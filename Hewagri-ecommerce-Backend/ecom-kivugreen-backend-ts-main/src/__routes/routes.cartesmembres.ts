import express from 'express'
import { __controllerCartesMembres } from '../__controllers/controller.cartesmembres'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesCartesMembres = express.Router()

// Carte membre PVC (achat payant, 1 an de validité) - requireManagementRole
// car cela engage un paiement FlexPay, même logique que
// cooperative/:id/adhesion/payer (routes.cooperatives.ts). L'isolation par
// coopérative ACTIVE de l'appelant est faite dans le contrôleur lui-même
// (resoudreIdCooperativeAppelant), pas via ownCooperativeParam puisqu'il
// n'y a pas de :idcooperative dans l'URL ici.
__routesCartesMembres.get("/:id_membre/statut", cooperativeIsolation.requireManagementRole, __controllerCartesMembres.statut)
__routesCartesMembres.post("/commander", cooperativeIsolation.requireManagementRole, __controllerCartesMembres.commander)
__routesCartesMembres.get("/:id_membre/verifierpaiement", cooperativeIsolation.requireManagementRole, __controllerCartesMembres.verifierPaiement)
