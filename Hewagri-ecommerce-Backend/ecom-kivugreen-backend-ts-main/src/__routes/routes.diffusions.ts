import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerDiffusions } from '../__controllers/controller.diffusions'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { ipClient } from '../__middlewares/middleware.ratelimit'

export const __routesDiffusions = express.Router()

// Garde-fou : 20 envois groupés par heure (chacun jusqu'à 500 destinataires).
const limiteEnvois = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => ipClient(req),
    standardHeaders: false,
    legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: "Trop d'envois groupés en une heure. Réessayez plus tard." },
})

// Messages groupés WhatsApp/SMS (controller.diffusions.ts) : admin plateforme ;
// l'envoi lui-même est réservé au super_admin.
__routesDiffusions.get('/destinataires', cooperativeIsolation.platformAdminOnly, __controllerDiffusions.destinataires)
__routesDiffusions.get('/historique', cooperativeIsolation.platformAdminOnly, __controllerDiffusions.historique)
__routesDiffusions.get('/historique/:reference', cooperativeIsolation.platformAdminOnly, __controllerDiffusions.detail)
__routesDiffusions.post('/envoyer', cooperativeIsolation.superAdminOnly, limiteEnvois, __controllerDiffusions.envoyer)
