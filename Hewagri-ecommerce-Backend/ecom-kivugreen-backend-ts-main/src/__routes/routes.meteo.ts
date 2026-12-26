import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerMeteo as C } from '../__controllers/controller.meteo'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { ipClient } from '../__middlewares/middleware.ratelimit'

/** Météo agricole (controller.meteo.ts). /lieux, /previsions et /culture sont ouvertes sans compte : voir isOptionalAuthRoute dans middleware.cookies.ts. */
export const __routesMeteo = express.Router()

const limite = (max: number) => rateLimit({
    windowMs: 5 * 60 * 1000, max, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.' },
})
__routesMeteo.get('/lieux', limite(200), C.lieux)
__routesMeteo.get('/previsions', limite(80), C.previsions)
__routesMeteo.get('/culture', limite(150), C.culture)
__routesMeteo.get('/mesparcelles', limite(80), C.mesParcelles)

// Administration : messages pour l'équipe, ouverture et seuils pour le super-administrateur.
const { platformAdminOnly, superAdminOnly } = cooperativeIsolation
__routesMeteo.get('/admin/etat', platformAdminOnly, C.adminEtat)
__routesMeteo.get('/admin/essai', platformAdminOnly, C.adminEssai)
__routesMeteo.post('/admin/messages', platformAdminOnly, C.adminMessage)
__routesMeteo.put('/admin/messages/:id', platformAdminOnly, C.adminMessage)
__routesMeteo.put('/admin/messages/:id/arret', platformAdminOnly, C.adminArreter)
__routesMeteo.put('/admin/ouverture', superAdminOnly, C.adminOuvrir)
__routesMeteo.put('/admin/seuils', superAdminOnly, C.adminSeuils)
