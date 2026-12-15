import express from 'express'
import { __controllerChefferies } from '../__controllers/controller.chefferies'

export const __routesChefferies = express.Router()
__routesChefferies.get('/list', __controllerChefferies.list)
__routesChefferies.get('/listbyterritoire/:idterritoire', __controllerChefferies.listbyterritoire)
__routesChefferies.get('/list/byterritoire/:idterritoire', __controllerChefferies.listbyterritoire)