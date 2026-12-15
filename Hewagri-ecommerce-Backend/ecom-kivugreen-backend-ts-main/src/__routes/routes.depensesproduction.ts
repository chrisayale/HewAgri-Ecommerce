import express from 'express'
import { __controllerDepensesProduction } from '../__controllers/controller.depensesproduction'

export const __routesDepensesProduction = express.Router()

// Isolation vérifiée DANS le contrôleur (resoudreAccesMembre) : le membre
// concerné lui-même (espace agriculteur E-commerce) ou un responsable de
// SA coopérative (POS) - jamais un autre rôle ni une autre coopérative.
__routesDepensesProduction.post('/depense/add', __controllerDepensesProduction.add)
__routesDepensesProduction.delete('/depense/:id', __controllerDepensesProduction.remove)
__routesDepensesProduction.get('/liste/:id_user', __controllerDepensesProduction.listbymember)
__routesDepensesProduction.get('/cashflow/:id_user', __controllerDepensesProduction.cashflow)
