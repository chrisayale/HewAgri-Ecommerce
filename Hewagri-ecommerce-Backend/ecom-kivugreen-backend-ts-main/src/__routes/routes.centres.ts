import express from 'express'
import { __controllerCentres } from '../__controllers/controller.centres'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

export const __routesCentres = express.Router()

// Public (POS, formulaire transporteur - voir middleware.cookies.ts isOptionalAuthRoute).
__routesCentres.get('/', __controllerCentres.listePublique)
__routesCentres.get('/trajets', __controllerCentres.trajetsPublics)
// Réseau logistique : administrateurs de la plateforme uniquement.
__routesCentres.get('/admin/list', cooperativeIsolation.platformAdminOnly, __controllerCentres.listeAdmin)
__routesCentres.post('/centre', cooperativeIsolation.platformAdminOnly, __controllerCentres.enregistrerCentre)
__routesCentres.put('/centre/:id', cooperativeIsolation.platformAdminOnly, __controllerCentres.enregistrerCentre)
__routesCentres.delete('/centre/:id', cooperativeIsolation.platformAdminOnly, __controllerCentres.supprimerCentre)
__routesCentres.post('/trajet', cooperativeIsolation.platformAdminOnly, __controllerCentres.enregistrerTrajet)
__routesCentres.put('/trajet/:id', cooperativeIsolation.platformAdminOnly, __controllerCentres.enregistrerTrajet)
__routesCentres.delete('/trajet/:id', cooperativeIsolation.platformAdminOnly, __controllerCentres.supprimerTrajet)
