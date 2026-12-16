import { __controllerMarketplace } from '../__controllers/controller.marketplaces'
import { __controllerCommandes } from '../__controllers/controller.commandes'
import express from 'express'
import { __controllerDocumentsCommande } from '../__controllers/controller.documentscommande'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesCommandes = express.Router()

__routesCommandes.get("/list", __controllerCommandes.list)
__routesCommandes.get("/list/bystate/:status", __controllerCommandes.listbystate)
__routesCommandes.get("/list/bystateandlivreur/:status", __controllerCommandes.listbystateanddeliver)
__routesCommandes.get("/list/byowner", __controllerCommandes.listbyowner)
__routesCommandes.get("/list/transactions/byowner", __controllerCommandes.listtransaction)
__routesCommandes.get("/list/bytransaction/:idtransaction", __controllerCommandes.listcommandebytransaction)
// Facture + bon de livraison (accès par référence de transaction, sans code de remise).
__routesCommandes.get("/document/:transaction", __controllerDocumentsCommande.document)
__routesCommandes.get("/mesachats", __controllerDocumentsCommande.mesAchats)
__routesCommandes.get("/list/bycooperative/:idcooperative", cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCommandes.listcommandebycooperative)
// Isolée par coopérative : la réponse inclut les montants financiers (commissions, net producteur).
__routesCommandes.get("/list/bycooperativeandstate/:idcooperative/:state", cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCommandes.listcommandebycooperativeandstate)
__routesCommandes.get("/ventes/bymember/:id_membre", cooperativeIsolation.financialMemberAccess('id_membre'), __controllerCommandes.ventesbymember)
__routesCommandes.post("/commande/add", __controllerMarketplace.placecommand)
__routesCommandes.post("/commande/retry", __controllerMarketplace.replacecommande)
__routesCommandes.put("/commande/validate/:idcommande", __controllerCommandes.validate)
__routesCommandes.put("/commande/beforevalidation/:idcommande", __controllerCommandes.beforevalidation)
__routesCommandes.put("/commande/changestate/:idcommande", __controllerCommandes.changestate)
