import express from 'express'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { limiterSignin } from '../__middlewares/middleware.ratelimit'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import { __controllerFormalisation as C, accesGuichet } from '../__controllers/controller.formalisation'

/**
 * Formalisation des coopératives (voir controller.formalisation.ts).
 *  - public       : connexion des agents du Guichet unique (whitelistée dans
 *                   middleware.cookies.ts, limitée en fréquence) ;
 *  - coopérative  : ses documents et ses demandes (POS) - même gouvernance
 *                   que /cooperatives/cooperative/:idcooperative/documents ;
 *  - admin        : vérification des documents, comptes du Guichet
 *                   (création / suspension réservées au super_admin, comme
 *                   les comptes des banques partenaires) ;
 *  - Guichet      : traitement des demandes (agent actif ou admin).
 */
export const __routesFormalisation = express.Router()

__routesFormalisation.post('/connexion', limiterSignin as any, C.connexion)
__routesFormalisation.get('/catalogue', C.catalogue)

__routesFormalisation.get('/cooperative/:idcooperative', cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), C.espaceCooperative)
__routesFormalisation.post('/cooperative/:idcooperative/demandes', cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), C.creerDemande)
__routesFormalisation.put('/cooperative/:idcooperative/demandes/:iddemande/repondre', cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), C.actionCooperative('repondre'))
__routesFormalisation.put('/cooperative/:idcooperative/demandes/:iddemande/annuler', cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam('idcooperative'), C.actionCooperative('annuler'))

__routesFormalisation.get('/documents', cooperativeIsolation.platformAdminOnly, C.documentsAVerifier)
__routesFormalisation.put('/documents/:idcooperative/:iddocument', cooperativeIsolation.platformAdminOnly, C.verifierDocument)
__routesFormalisation.get('/agents', cooperativeIsolation.platformAdminOnly, C.listeAgents)
__routesFormalisation.post('/agents', cooperativeIsolation.superAdminOnly, C.creerAgent)
__routesFormalisation.put('/agents/:idagent/statut', cooperativeIsolation.superAdminOnly, C.statutAgent)

__routesFormalisation.get('/demandes', accesGuichet, C.listeDemandes)
__routesFormalisation.get('/demandes/:iddemande', accesGuichet, C.detailDemande)
__routesFormalisation.put('/demandes/:iddemande/prendre-en-charge', accesGuichet, C.actionGuichet('prendre_en_charge'))
__routesFormalisation.put('/demandes/:iddemande/complement', accesGuichet, C.actionGuichet('demander_complement'))
__routesFormalisation.put('/demandes/:iddemande/terminer', accesGuichet, C.actionGuichet('terminer'))
__routesFormalisation.put('/demandes/:iddemande/rejeter', accesGuichet, C.actionGuichet('rejeter'))
__routesFormalisation.post('/demandes/:iddemande/documents', accesGuichet, ...fileUploadMiddlewares.generic, C.delivrerDocument)
