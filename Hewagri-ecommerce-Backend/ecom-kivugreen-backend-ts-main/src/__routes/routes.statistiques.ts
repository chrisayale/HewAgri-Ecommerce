import { __controlerStatistics } from '../__controllers/controller.statistics'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesStatistiques = express.Router()
// SECURITY: these 4 routes used to have no role/isolation middleware at all -
// /stat/dashboard was readable by any authenticated role (client, agent...),
// and the two "ventes"/"approvionnements" routes destructured
// currentuser.roles/id_cooperative but never actually checked them, so any
// authenticated user could read another cooperative's or member's full
// sales/valorisation history by just changing the :id in the URL.
// /stat/dashboard agrège TOUTES les coopératives (plateforme) - réservé au
// personnel plateforme (super_admin/admin), pas au manager d'une seule
// coopérative (voir platformAdminOnly vs requireManagementRole).
__routesStatistiques.get("/stat/dashboard", cooperativeIsolation.platformAdminOnly, __controlerStatistics.dashboard)
// Pilotage complet (ventes, commandes, clients, production, tâches) - admin plateforme.
__routesStatistiques.get("/stat/pilotage", cooperativeIsolation.platformAdminOnly, __controlerStatistics.pilotage)
__routesStatistiques.get("/stat/cooperatives", cooperativeIsolation.platformAdminOnly, __controlerStatistics.indicateursCooperatives)
__routesStatistiques.get("/ventes/bycooperative/:idcooperative", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), __controlerStatistics.historiquevalidatedcommandes)
__routesStatistiques.get("/ventes/bymember/:id_member", cooperativeIsolation.financialMemberAccess('id_member'), __controlerStatistics.historiquevalidatedcommandesformember)
__routesStatistiques.get("/approvionnements/bymember/:id_member", cooperativeIsolation.financialMemberAccess('id_member'), __controlerStatistics.historiqueapprovisonnementmember)
