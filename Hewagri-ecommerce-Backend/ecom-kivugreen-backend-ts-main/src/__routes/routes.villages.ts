import { __controllerVillages } from '../__controllers/controller.villages'
import express from 'express'

export const __routesVillages = express.Router()

__routesVillages.get("/list", __controllerVillages.list)
__routesVillages.get("/village/:id_village", __controllerVillages.getvillagebyid)
__routesVillages.get("/list/byterritory/:idterritoire", __controllerVillages.listbyterritoire)
__routesVillages.get("/list/by/:idterritoire", __controllerVillages.listbyterritoire)
__routesVillages.get("/list/bygroupement/:idgroupement", __controllerVillages.listbygroupement)
__routesVillages.get("/list/byprovince/:idprovince", __controllerVillages.listbyprovince)