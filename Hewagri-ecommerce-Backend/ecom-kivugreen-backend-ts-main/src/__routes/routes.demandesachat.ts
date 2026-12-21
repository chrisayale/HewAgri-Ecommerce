import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerDemandesAchat } from '../__controllers/controller.demandesachat'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { ipClient } from '../__middlewares/middleware.ratelimit'

export const __routesDemandesAchat = express.Router()

// Public (formulaire e-commerce) - voir middleware.cookies.ts isOptionalAuthRoute.
__routesDemandesAchat.get('/references', __controllerDemandesAchat.references)

// Client connecté (e-commerce). Anti-abus : 10 publications par heure et par IP.
const limitePublication = rateLimit({
    windowMs: 60 * 60 * 1000, max: 10, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: "Trop de demandes publiées en peu de temps. Réessayez plus tard." },
})
__routesDemandesAchat.post('/demande', limitePublication, __controllerDemandesAchat.creer)
__routesDemandesAchat.get('/mes', __controllerDemandesAchat.mesDemandes)
__routesDemandesAchat.put('/demande/:id/annuler', __controllerDemandesAchat.annuler)
__routesDemandesAchat.put('/demande/:id/offres/:idoffre/retenir', __controllerDemandesAchat.retenirOffre)

// Coopérative (POS) : coopérative ACTIVE de l'appelant, résolue dans le contrôleur.
__routesDemandesAchat.get('/pos/list', cooperativeIsolation.requireManagementRole, __controllerDemandesAchat.listePOS)
__routesDemandesAchat.get('/pos/compteur', cooperativeIsolation.requireManagementRole, __controllerDemandesAchat.compteurPOS)
__routesDemandesAchat.put('/pos/vues', cooperativeIsolation.requireManagementRole, __controllerDemandesAchat.marquerVues)
__routesDemandesAchat.put('/pos/demande/:id/offre', cooperativeIsolation.requireManagementRole, __controllerDemandesAchat.envoyerOffre)
__routesDemandesAchat.delete('/pos/demande/:id/offre', cooperativeIsolation.requireManagementRole, __controllerDemandesAchat.retirerOffre)
