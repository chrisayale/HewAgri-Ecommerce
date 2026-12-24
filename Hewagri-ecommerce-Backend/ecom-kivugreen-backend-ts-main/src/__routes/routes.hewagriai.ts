import express, { NextFunction, Request, Response } from 'express'
import rateLimit from 'express-rate-limit'
import os from 'os'
import { __controllerHewagriAI as C } from '../__controllers/controller.hewagriai'
import { MAX_VIDEO } from '../__helpers/helper.hewagriai'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { createFileUploadMiddleware } from '../__middlewares/middleware.fileupload'
import { ipClient } from '../__middlewares/middleware.ratelimit'

/**
 * HewAgri AI (controller.hewagriai.ts). /etat et /fiches sont ouvertes sans
 * compte : voir isOptionalAuthRoute dans middleware.cookies.ts. Aucun chemin ne
 * contient « /list » : middleware.accessvalidator.ts tronque l'adresse à cet endroit.
 */
export const __routesHewagriAI = express.Router()

const limite = (max: number) => rateLimit({
    windowMs: 15 * 60 * 1000, max, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.' },
})
// Sur le disque, pas en mémoire : une vidéo peut peser 40 Mo.
const media = createFileUploadMiddleware({ maxFileSize: MAX_VIDEO, useTempFiles: true, tempFileDir: os.tmpdir() })
const genre = (req: Request, _res: Response, next: NextFunction) => (['experts', 'traitements'].includes(req.params.genre) ? next() : next('route'))
const { platformAdminOnly, superAdminOnly } = cooperativeIsolation

// Visiteurs
__routesHewagriAI.get('/etat', C.etat)
__routesHewagriAI.get('/fiches', C.fiches)

// Compte connecté
__routesHewagriAI.get('/analyses', C.mesAnalyses)
__routesHewagriAI.post('/analyses', limite(20), ...media, C.analyser)
__routesHewagriAI.get('/analyses/:id', C.monAnalyse)
__routesHewagriAI.delete('/analyses/:id', C.supprimerAnalyse)
__routesHewagriAI.post('/analyses/:id/questions', limite(40), C.questionner)
__routesHewagriAI.get('/mesfiches', C.mesFiches)
__routesHewagriAI.post('/mesfiches/:genre', limite(20), genre, C.proposerFiche)
__routesHewagriAI.put('/mesfiches/:genre/:id', limite(40), genre, C.proposerFiche)

// Administration
__routesHewagriAI.get('/admin/fiches', platformAdminOnly, C.adminFiches)
__routesHewagriAI.get('/admin/suivi', platformAdminOnly, C.adminSuivi)
__routesHewagriAI.get('/admin/cle', superAdminOnly, C.adminCle)
__routesHewagriAI.put('/admin/cle', limite(20), superAdminOnly, C.adminEnregistrerCle)
__routesHewagriAI.delete('/admin/cle', superAdminOnly, C.adminRetirerCle)
__routesHewagriAI.post('/admin/:genre', platformAdminOnly, genre, C.adminEnregistrer)
__routesHewagriAI.put('/admin/:genre/:id', platformAdminOnly, genre, C.adminEnregistrer)
__routesHewagriAI.put('/admin/:genre/:id/moderation', platformAdminOnly, genre, C.adminModerer)
