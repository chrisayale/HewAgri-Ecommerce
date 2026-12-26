import { vueEnsembleCooperative } from '../__controllers/controller.vueensemble';
import { __controllerCooperatives } from '../__controllers/controller.cooperatives';
import { coopecModelValidator, onValidate, userModelOnSignin, userModelValidator } from '../__middlewares/middleware.datavalidator'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

import { limiterSignup } from '../__middlewares/middleware.ratelimit'
import express from 'express';

export const __routesCooperatives = express.Router()

__routesCooperatives.get("/list", __controllerCooperatives.list)
// SECURITY: add/update/delete n'avaient aucun contrôle de rôle - n'importe
// quel utilisateur authentifié pouvait créer/modifier/supprimer une
// coopérative. Seul le super_admin (rôle 1) peut créer directement une
// coopérative ou valider/rejeter une demande - voir demande() pour le
// cycle normal (ecommerce/mobile POS -> en_attente -> validation).
__routesCooperatives.post("/cooperative/add", cooperativeIsolation.superAdminOnly, ...fileUploadMiddlewares.cooperative, __controllerCooperatives.add) // onValidate(coopecModelValidator)
__routesCooperatives.post("/cooperative/demande", limiterSignup as any, ...fileUploadMiddlewares.demandeCooperative, __controllerCooperatives.demande)
__routesCooperatives.put("/cooperative/:idcooperative/valider", cooperativeIsolation.superAdminOnly, __controllerCooperatives.valider)
__routesCooperatives.put("/cooperative/:idcooperative/rejeter", cooperativeIsolation.superAdminOnly, __controllerCooperatives.rejeter)
__routesCooperatives.put("/cooperative/:idcooperative/desactiver", cooperativeIsolation.superAdminOnly, __controllerCooperatives.desactiver)
__routesCooperatives.put("/cooperative/:idcooperative/code-acces", cooperativeIsolation.superAdminOnly, __controllerCooperatives.codeAcces)
// Accès direct au POS mobile sans mot de passe/PIN - réservé au super_admin.
__routesCooperatives.post("/cooperative/:idcooperative/pos-access", cooperativeIsolation.superAdminOnly, __controllerCooperatives.posAccess)
// Vérification du PIN coopérative (authentification/accès) - publique,
// comme /users/user/auth/bank (voir exludedRoutes dans middleware.cookies.ts).
__routesCooperatives.post("/cooperative/verifierpin", __controllerCooperatives.verifierPin)
__routesCooperatives.put("/cooperative/addmembers", __controllerCooperatives.addmemebers)
__routesCooperatives.put("/cooperative/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerCooperatives.update)
// Logo seul - utilisable par un responsable de SA PROPRE coopérative
// (Admin super_admin inclus via requireManagementRole), contrairement à
// update() ci-dessus (superAdminOnly).
// Centre de collecte / d'embarquement (POS) : gestionnaire de SA coopérative.
__routesCooperatives.put("/cooperative/:idcooperative/centrecollecte", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCooperatives.updateCentreCollecte)
// Profil complété par la coopérative elle-même après validation (POS).
__routesCooperatives.put("/cooperative/:idcooperative/profil", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCooperatives.completerProfil)
__routesCooperatives.put("/cooperative/:idcooperative/logo", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), ...fileUploadMiddlewares.cooperativeLogoOptionnel, __controllerCooperatives.updateLogo)
__routesCooperatives.delete("/cooperative/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerCooperatives.delete)
__routesCooperatives.get("/cooperative/:idcooperative", __controllerCooperatives.getonebyid)
// Vitrine publique (production, ventes, réputation) - voir middleware.cookies.ts.
__routesCooperatives.get("/cooperative/:idcooperative/vitrine", __controllerCooperatives.vitrine)
// Mini-dashboard complet (profil, digitalisation, KPIs, activités) - réservé au super_admin.
__routesCooperatives.get("/cooperative/:idcooperative/dashboard", cooperativeIsolation.superAdminOnly, __controllerCooperatives.dashboard)
// Chiffres détaillés de la même page : ventes, produits, crédits, évolution par mois.
__routesCooperatives.get("/cooperative/:idcooperative/vue-ensemble", cooperativeIsolation.superAdminOnly, vueEnsembleCooperative)
// Enregistrement d'un paiement d'adhésion (opération courante) - responsable
// de gestion de SA PROPRE coopérative (manager/admin/super_admin), pas
// réservé au super_admin contrairement à la configuration (update() ci-dessus).
__routesCooperatives.post("/cooperative/:idcooperative/adhesion/payer", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCooperatives.payerAdhesion)
// Synthèse financière POS (adhésions + commissions coopérative/KivuGreen) -
// même gouvernance que payerAdhesion : lecture seule, jamais superAdminOnly
// pour que le POS d'une coopérative consulte SES PROPRES données.
__routesCooperatives.get("/cooperative/:idcooperative/synthese-financiere", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerCooperatives.syntheseFinanciere)
// Ajout progressif d'un document (statut formel/informel, forme juridique -
// voir helper.formalisation.ts) - même gouvernance que payerAdhesion/
// synthese-financiere : la coopérative gère ses propres pièces.
__routesCooperatives.post("/cooperative/:idcooperative/documents", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), ...fileUploadMiddlewares.generic, __controllerCooperatives.ajouterDocument)
