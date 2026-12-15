import express from 'express'
import { __controllerPays } from '../__controllers/controller.pays'

export const __routesPays = express.Router()
__routesPays.get('/list', __controllerPays.list)