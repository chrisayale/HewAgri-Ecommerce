import { __controllerUnities } from '../__controllers/controller.unitiesmesures'
import express from 'express'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __rouetesUnities = express.Router()
// Lecture ouverte aux comptes connectés (produits, stocks, POS) ; ?stats=1 ajoute
// les utilisations de chaque unité. Écriture réservée à l'admin plateforme.
__rouetesUnities.get("/list", __controllerUnities.list)
__rouetesUnities.post("/unity/add", cooperativeIsolation.platformAdminOnly, __controllerUnities.add)
__rouetesUnities.put("/unity/:id", cooperativeIsolation.platformAdminOnly, __controllerUnities.update)
__rouetesUnities.delete("/unity/:id", cooperativeIsolation.platformAdminOnly, __controllerUnities.delete)