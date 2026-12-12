import { __controllerCooperatives } from '../__controllers/controller.cooperatives';
import { coopecModelValidator, onValidate, userModelOnSignin, userModelValidator } from '../__middlewares/middleware.datavalidator'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

import express from 'express';

export const __routesCooperatives = express.Router()

__routesCooperatives.get("/list", __controllerCooperatives.list)
// SECURITY: add/update/delete n'avaient aucun contrôle de rôle - n'importe
// quel utilisateur authentifié pouvait créer/modifier/supprimer une
// coopérative. Seul le super_admin (rôle 1) peut créer directement une
// coopérative ou valider/rejeter une demande - voir demande() pour le
// cycle normal (ecommerce/mobile POS -> en_attente -> validation).
__routesCooperatives.post("/cooperative/add", cooperativeIsolation.superAdminOnly, ...fileUploadMiddlewares.cooperative, __controllerCooperatives.add) // onValidate(coopecModelValidator)
__routesCooperatives.post("/cooperative/demande", __controllerCooperatives.demande)
__routesCooperatives.put("/cooperative/:idcooperative/valider", cooperativeIsolation.superAdminOnly, __controllerCooperatives.valider)
__routesCooperatives.put("/cooperative/:idcooperative/rejeter", cooperativeIsolation.superAdminOnly, __controllerCooperatives.rejeter)
__routesCooperatives.put("/cooperative/:idcooperative/desactiver", cooperativeIsolation.superAdminOnly, __controllerCooperatives.desactiver)
// Accès direct au POS mobile sans mot de passe/PIN - réservé au super_admin.
__routesCooperatives.post("/cooperative/:idcooperative/pos-access", cooperativeIsolation.superAdminOnly, __controllerCooperatives.posAccess)
// Vérification du PIN coopérative (authentification/accès) - publique,
// comme /users/user/auth/bank (voir exludedRoutes dans middleware.cookies.ts).
__routesCooperatives.post("/cooperative/verifierpin", __controllerCooperatives.verifierPin)
__routesCooperatives.put("/cooperative/addmembers", __controllerCooperatives.addmemebers)
__routesCooperatives.put("/cooperative/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerCooperatives.update)
__routesCooperatives.delete("/cooperative/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerCooperatives.delete)
__routesCooperatives.get("/cooperative/:idcooperative", __controllerCooperatives.getonebyid)
// Mini-dashboard complet (profil, digitalisation, KPIs, activités) - réservé au super_admin.
__routesCooperatives.get("/cooperative/:idcooperative/dashboard", cooperativeIsolation.superAdminOnly, __controllerCooperatives.dashboard)
