import express from 'express'
import { __controllerLivraisons } from '../__controllers/controller.livraisons'

export const __routesLivraisons = express.Router()

// Accès public (acheteur invité ou connecté, livreur) - voir
// middleware.accessvalidator.ts isOptionalAuthRoute() pour /:transaction et
// /:transaction/ouverture (suivi + confirmation acheteur sans compte).
// /remise reste réservé en pratique au livreur qui détient le code scanné
// (contrôle fait dans le contrôleur, pas par rôle - cohérent avec le code
// de remise lui-même comme preuve de possession).
__routesLivraisons.get("/:transaction", __controllerLivraisons.getByTransaction)
__routesLivraisons.put("/:transaction/remise", __controllerLivraisons.confirmerRemise)
__routesLivraisons.put("/:transaction/ouverture", __controllerLivraisons.confirmerOuverture)
