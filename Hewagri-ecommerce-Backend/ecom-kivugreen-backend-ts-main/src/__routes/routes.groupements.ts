import express from 'express'
import { __controllerGroupements } from '../__controllers/controller.groupements'

export const __routesGroupements = express.Router()
__routesGroupements.get('/list', __controllerGroupements.list)
__routesGroupements.get('/listbychefferie/:idchefferie', __controllerGroupements.listbychefferie)
__routesGroupements.get('/list/bychefferie/:idchefferie', __controllerGroupements.listbychefferie)