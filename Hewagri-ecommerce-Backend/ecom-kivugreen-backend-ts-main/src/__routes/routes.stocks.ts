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
// Regroupement par produit (FIFO/FEFO) - écran de gestion des stocks POS.
__routesStocks.get('/stock/parproduit/:idcooperative', cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerStocks.parProduit)
__routesStocks.get('/stock/ecoulement/:idcooperative', cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerStocks.ecoulement)
// id_cooperative dans le body de ces routes est désormais forcé depuis
// le token (cooperativeIsolation.enforceCooperativeId), pas accepté tel quel
// depuis le body - voir controller.stocks.ts (in / editpriceonmarketplaec /
// mettreEnLigne / modifierEnLigne / retirerDeLigne).
__routesStocks.post('/stock/in', __controllerStocks.in)
__routesStocks.post('/stock/editproductprice', __controllerStocks.editpriceonmarketplaec)
// Isolation vérifiée DANS le contrôleur (cooperativeIsolation.resource() ne
// reconnaît pas le paramètre :idhasproduct, et le modèle concerné est
// Hasproducts, pas Stocks).
__routesStocks.get('/stock/proposerprixvente/:idhasproduct', __controllerStocks.proposerPrixVente)
__routesStocks.post('/stock/mettreenligne', __controllerStocks.mettreEnLigne)
__routesStocks.put('/stock/modifierenligne', __controllerStocks.modifierEnLigne)
__routesStocks.put('/stock/retirerdeligne', __controllerStocks.retirerDeLigne)
// Suivi du paiement KivuGreen-HewAgri -> coopérative - jamais la coopérative
// elle-même (platformAdminOnly, voir controller.stocks.ts).
__routesStocks.put('/historique/:idhistorique/validerqualitekivugreen', cooperativeIsolation.platformAdminOnly, __controllerStocks.validerQualiteKivugreen)
__routesStocks.put('/historique/:idhistorique/payerkivugreen', cooperativeIsolation.platformAdminOnly, __controllerStocks.payerKivugreen)