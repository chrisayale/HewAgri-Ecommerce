import { __controllerCategscooperatives } from '../__controllers/controller.categscoopec'
import express from 'express'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesCategcoope = express.Router()

// Lecture ouverte aux comptes connectés (formulaires des coopératives, crédits) ;
// ?stats=1 ajoute les chiffres par catégorie. Écriture réservée à l'admin plateforme.
__routesCategcoope.get("/list", __controllerCategscooperatives.list)
__routesCategcoope.post("/coopeccateg/add", cooperativeIsolation.platformAdminOnly, __controllerCategscooperatives.add)
__routesCategcoope.put("/coopeccateg/:idcateg", cooperativeIsolation.platformAdminOnly, __controllerCategscooperatives.update)
__routesCategcoope.delete("/coopeccateg/:idcateg", cooperativeIsolation.platformAdminOnly, __controllerCategscooperatives.delete)