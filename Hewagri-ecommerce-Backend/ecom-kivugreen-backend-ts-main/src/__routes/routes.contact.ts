import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerContact } from '../__controllers/controller.contact'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { ipClient } from '../__middlewares/middleware.ratelimit'

export const __routesContact = express.Router()

// Anti-spam : 5 messages par quart d'heure et par adresse IP.
const limiteMessages = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => ipClient(req),
    standardHeaders: false,
    legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: "Vous avez envoyé plusieurs messages en peu de temps. Réessayez dans quelques minutes, ou écrivez-nous sur WhatsApp." },
})

// Public (page kivugreen.cd/contact, voir middleware.cookies.ts isOptionalAuthRoute).
__routesContact.post('/message', limiteMessages, __controllerContact.envoyer)
// Boîte de réception : super_admin / admin plateforme uniquement.
__routesContact.get('/admin/list', cooperativeIsolation.platformAdminOnly, __controllerContact.listeAdmin)
__routesContact.put('/admin/message/:id', cooperativeIsolation.platformAdminOnly, __controllerContact.changerStatut)
__routesContact.delete('/admin/message/:id', cooperativeIsolation.platformAdminOnly, __controllerContact.supprimer)
