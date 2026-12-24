import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerAnnonces as C, accesAnnonceur } from '../__controllers/controller.annonces'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { createFileUploadMiddleware } from '../__middlewares/middleware.fileupload'
import { ipClient } from '../__middlewares/middleware.ratelimit'

/**
 * Annonces de parcelles et de matériel agricole (controller.annonces.ts).
 * /publiques, /references et /demande sont ouvertes sans compte : voir
 * isOptionalAuthRoute dans middleware.cookies.ts. Aucun chemin ne contient
 * « /list » : middleware.accessvalidator.ts tronque l'adresse à cet endroit.
 */
export const __routesAnnonces = express.Router()

const limite = (max: number) => rateLimit({
    windowMs: 15 * 60 * 1000, max, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.' },
})
const photo = createFileUploadMiddleware({ maxFileSize: 10 * 1024 * 1024 })
const { platformAdminOnly, superAdminOnly } = cooperativeIsolation

// Visiteurs
__routesAnnonces.get('/references', C.references)
__routesAnnonces.get('/publiques', C.publiques)
__routesAnnonces.get('/publiques/:id', C.publique)
__routesAnnonces.post('/demande', limite(5), C.demande)

// Annonceur
__routesAnnonces.get('/moncompte', C.monCompte)
__routesAnnonces.get('/mes', accesAnnonceur, C.mesAnnonces)
__routesAnnonces.post('/mes', accesAnnonceur, C.creer)
__routesAnnonces.put('/mes/:id', accesAnnonceur, C.modifier)
__routesAnnonces.delete('/mes/:id', accesAnnonceur, C.supprimer)
__routesAnnonces.put('/mes/:id/conclue', accesAnnonceur, C.conclure)
__routesAnnonces.post('/mes/:id/images', accesAnnonceur, ...photo, C.ajouterImage)
__routesAnnonces.delete('/mes/:id/images/:nom', accesAnnonceur, C.retirerImage)
__routesAnnonces.post('/mes/:id/payer', limite(15), accesAnnonceur, C.payer)
__routesAnnonces.get('/mes/:id/paiement/:reference', accesAnnonceur, C.suivrePaiement)

// Administration ; création de comptes et tarifs : super-administration, comme les transporteurs et la configuration.
__routesAnnonces.get('/admin/annonceurs', platformAdminOnly, C.adminAnnonceurs)
__routesAnnonces.put('/admin/annonceurs/:id/valider', superAdminOnly, C.validerAnnonceur)
__routesAnnonces.put('/admin/annonceurs/:id/rejeter', platformAdminOnly, C.rejeterAnnonceur)
__routesAnnonces.put('/admin/annonceurs/:id/statut', platformAdminOnly, C.basculerAnnonceur)
__routesAnnonces.get('/admin/annonces', platformAdminOnly, C.adminAnnonces)
__routesAnnonces.put('/admin/annonces/:id/moderation', platformAdminOnly, C.modererAnnonce)
__routesAnnonces.get('/admin/tarifs', platformAdminOnly, C.adminTarifs)
__routesAnnonces.post('/admin/tarifs', superAdminOnly, C.enregistrerTarif)
__routesAnnonces.put('/admin/tarifs/:id', superAdminOnly, C.enregistrerTarif)
__routesAnnonces.delete('/admin/tarifs/:id', superAdminOnly, C.supprimerTarif)
