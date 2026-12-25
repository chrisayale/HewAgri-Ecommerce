import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerMeteo as C } from '../__controllers/controller.meteo'
import { ipClient } from '../__middlewares/middleware.ratelimit'

/** Météo agricole (controller.meteo.ts). /lieux et /previsions sont ouvertes sans compte : voir isOptionalAuthRoute dans middleware.cookies.ts. */
export const __routesMeteo = express.Router()

const limite = (max: number) => rateLimit({
    windowMs: 5 * 60 * 1000, max, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.' },
})
__routesMeteo.get('/lieux', limite(200), C.lieux)
__routesMeteo.get('/previsions', limite(80), C.previsions)
__routesMeteo.get('/mesparcelles', limite(80), C.mesParcelles)
