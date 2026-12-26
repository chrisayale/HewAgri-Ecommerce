import express from 'express'
import { __controllerAssistant as C } from '../__controllers/controller.assistant'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'

/** Assistant WhatsApp. /message et /audio sont sans compte (isOptionalAuthRoute) mais exigent la clé du service WhatsApp. */
export const __routesAssistant = express.Router()

// Type propre au service : express.json() global ne le lit pas, le message n'entre donc pas dans les journaux. La clé est vérifiée avant de lire le corps.
__routesAssistant.post('/message', C.cleObligatoire, express.json({ type: 'application/vnd.hewagri.message+json', limit: '18mb' }), C.message)
__routesAssistant.post('/audio', C.cleObligatoire, express.json({ type: 'application/vnd.hewagri.message+json', limit: '2kb' }), C.audio)
__routesAssistant.get('/admin', cooperativeIsolation.superAdminOnly, C.suivi)
__routesAssistant.put('/admin', cooperativeIsolation.superAdminOnly, C.regler)
__routesAssistant.put('/admin/demandes/:id/traiter', cooperativeIsolation.superAdminOnly, C.clorre)
