import express from 'express'
import { __controllerParcelles } from '../__controllers/controller.parcelles'

export const __routesParcelles = express.Router()

__routesParcelles.get('/list', __controllerParcelles.list)
__routesParcelles.get('/byuser/:id_user', __controllerParcelles.listByUser)
__routesParcelles.get('/:id', __controllerParcelles.getById)
__routesParcelles.post('/add', __controllerParcelles.create)
__routesParcelles.put('/:id', __controllerParcelles.update)
__routesParcelles.delete('/:id', __controllerParcelles.delete)
