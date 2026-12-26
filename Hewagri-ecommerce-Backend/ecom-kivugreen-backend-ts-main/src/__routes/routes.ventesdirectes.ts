import express from 'express'
import { __controllerVentesDirectes } from '../__controllers/controller.ventesdirectes'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesVentesDirectes = express.Router()

// Caisse : réservée aux responsables, et chacun ne voit que sa coopérative.
const acces = [cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam()]

__routesVentesDirectes.get('/cooperative/:id_cooperative/catalogue', ...acces, __controllerVentesDirectes.catalogue)
__routesVentesDirectes.get('/cooperative/:id_cooperative', ...acces, __controllerVentesDirectes.journal)
__routesVentesDirectes.post('/cooperative/:id_cooperative', ...acces, __controllerVentesDirectes.creer)
__routesVentesDirectes.put('/cooperative/:id_cooperative/vente/:id_vente/annuler', ...acces, __controllerVentesDirectes.annuler)
