import { __controllerTypelivraison } from '../__controllers/controller.typelivraison'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesTypelivraison = express.Router()

// Lecture publique (panier) ; écriture réservée aux administrateurs de la plateforme.
__routesTypelivraison.get("/list", __controllerTypelivraison.list)
__routesTypelivraison.put("/typeslivraison/:id", cooperativeIsolation.platformAdminOnly, __controllerTypelivraison.update)
__routesTypelivraison.delete("/typeslivraison/:id", cooperativeIsolation.platformAdminOnly, __controllerTypelivraison.delete)
__routesTypelivraison.post("/typeslivraison/add", cooperativeIsolation.platformAdminOnly, __controllerTypelivraison.add)
