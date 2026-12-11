import { __controllerMembers } from '../__controllers/controller.members'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesMembers = express.Router()

__routesMembers.get("/list", cooperativeIsolation.listFilter, __controllerMembers.list)
__routesMembers.get("/list/bycooperative/:idcooperative", cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerMembers.listbycooperative)
// Liste volontairement TOUS les membres SAUF ceux de idcooperative (usage
// transverse) - réservée au super_admin, ce n'est pas un endpoint Coop Admin.
__routesMembers.get("/list/byothercooperatives/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerMembers.listbyothercooperative)