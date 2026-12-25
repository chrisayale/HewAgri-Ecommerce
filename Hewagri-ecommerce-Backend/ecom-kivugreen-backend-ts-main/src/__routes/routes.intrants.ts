import express from 'express'
import rateLimit from 'express-rate-limit'
import { __controllerIntrants as C, accesSemencier } from '../__controllers/controller.intrants'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { createFileUploadMiddleware } from '../__middlewares/middleware.fileupload'
import { ipClient } from '../__middlewares/middleware.ratelimit'

/**
 * Semences et produits phytosanitaires (controller.intrants.ts). Les adresses
 * des visiteurs sont ouvertes sans compte : voir isOptionalAuthRoute dans
 * middleware.cookies.ts. Aucun chemin ne contient « /list ».
 */
export const __routesIntrants = express.Router()

const limite = (max: number) => rateLimit({
    windowMs: 15 * 60 * 1000, max, keyGenerator: (req) => ipClient(req), standardHeaders: false, legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.' },
})
const photo = createFileUploadMiddleware({ maxFileSize: 10 * 1024 * 1024 })
const { platformAdminOnly, superAdminOnly } = cooperativeIsolation
const R = __routesIntrants

// Visiteurs
R.get('/references', C.references)
R.get('/publics', C.publics)
R.get('/publics/:slug', C.public)
R.get('/panier', C.panier)
R.post('/demande', limite(5), C.demande)
R.post('/commandes', limite(20), C.commander)
R.get('/commandes/:reference', C.suivre)
R.post('/commandes/:reference/payer', limite(15), C.payer)

// Semencier
R.get('/moncompte', C.monCompte)
R.get('/mes/catalogue', accesSemencier, C.monCatalogue)
R.get('/mes/offres', accesSemencier, C.mesOffres)
R.post('/mes/offres', accesSemencier, C.enregistrerOffre)
R.put('/mes/offres/:id', accesSemencier, C.enregistrerOffre)
R.delete('/mes/offres/:id', accesSemencier, C.supprimerOffre)
R.get('/mes/commandes', accesSemencier, C.mesCommandes)
R.put('/mes/commandes/:id/statut', accesSemencier, C.avancerCommande)

// Administration ; comptes, commissions et versements : super-administration.
R.get('/admin/categories', platformAdminOnly, C.adminCategories)
R.post('/admin/categories', platformAdminOnly, C.enregistrerCategorie)
R.put('/admin/categories/:id', platformAdminOnly, C.enregistrerCategorie)
R.delete('/admin/categories/:id', platformAdminOnly, C.supprimerCategorie)
R.get('/admin/produits', platformAdminOnly, C.adminProduits)
R.post('/admin/produits', platformAdminOnly, C.enregistrerProduit)
R.put('/admin/produits/vente', platformAdminOnly, C.basculerVente)
R.get('/admin/produits/:id', platformAdminOnly, C.adminProduit)
R.put('/admin/produits/:id', platformAdminOnly, C.enregistrerProduit)
R.delete('/admin/produits/:id', platformAdminOnly, C.supprimerProduit)
R.post('/admin/produits/:id/images', platformAdminOnly, ...photo, C.ajouterImage)
R.delete('/admin/produits/:id/images/:nom', platformAdminOnly, C.retirerImage)
R.get('/admin/semenciers', platformAdminOnly, C.adminSemenciers)
R.put('/admin/semenciers/:id/valider', superAdminOnly, C.validerSemencier)
R.put('/admin/semenciers/:id/rejeter', platformAdminOnly, C.rejeterSemencier)
R.put('/admin/semenciers/:id', superAdminOnly, C.reglerSemencier)
R.get('/admin/offres', platformAdminOnly, C.adminOffres)
R.put('/admin/offres/:id/moderation', platformAdminOnly, C.modererOffre)
R.get('/admin/commandes', platformAdminOnly, C.adminCommandes)
R.put('/admin/commandes/:id/annuler', superAdminOnly, C.annulerCommande)
R.put('/admin/commandes/:id/versement', superAdminOnly, C.noterVersement)
