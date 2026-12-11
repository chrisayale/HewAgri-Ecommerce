import { __controllerStocks } from '../__controllers/controller.stocks'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesStocks = express.Router()

__routesStocks.get('/list', cooperativeIsolation.listFilter, __controllerStocks.list)
__routesStocks.get('/historiques/:id_cooperative', cooperativeIsolation.ownCooperativeParam(), __controllerStocks.historiqueapprovisionnement)
__routesStocks.get('/register/:id_cooperative', cooperativeIsolation.ownCooperativeParam(), __controllerStocks.getasregister)
__routesStocks.get('/byuser/historiques/:id_membre', cooperativeIsolation.memberByUserId(), __controllerStocks.historiqueapprovisionnementmembrecooperative)
__routesStocks.get('/stock/histories/:idstock', cooperativeIsolation.resource('Stocks'), __controllerStocks.history)
__routesStocks.get('/stock/finished/:idstock', cooperativeIsolation.resource('Stocks'), __controllerStocks.history)
__routesStocks.get('/stock/:idcooperative', cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerStocks.getonebycoopec)
__routesStocks.get('/stock/byid/:idstock', cooperativeIsolation.resource('Stocks'), __controllerStocks.getonebyid)
// id_cooperative dans le body de ces deux routes est désormais forcé depuis
// le token (cooperativeIsolation.enforceCooperativeId), pas accepté tel quel
// depuis le body - voir controller.stocks.ts (in / editpriceonmarketplaec).
__routesStocks.post('/stock/in', __controllerStocks.in)
__routesStocks.post('/stock/editproductprice', __controllerStocks.editpriceonmarketplaec)