import { __controllerServices } from '../__controllers/controller.services'
import express from 'express'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import rateLimit from 'express-rate-limit'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { ipClient } from '../__middlewares/middleware.ratelimit'

export const __routesServices = express.Router()

__routesServices.post("/service/sendsms", __controllerServices.onsendsms)
// Newsletter : inscription publique (anti-spam 10 / 15 min par IP), liste admin.
const limiteNewsletter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: (req) => ipClient(req),
    standardHeaders: false,
    legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: "Trop de tentatives. Réessayez dans quelques minutes." },
})
__routesServices.post("/service/newsletters", limiteNewsletter, __controllerServices.subscribetonewsletter)
__routesServices.get("/newsletters/admin/list", cooperativeIsolation.platformAdminOnly, __controllerServices.listenewsletter)
__routesServices.delete("/newsletters/admin/:id", cooperativeIsolation.platformAdminOnly, __controllerServices.supprimernewsletter)
__routesServices.get("/carousels", __controllerServices.listcarousels)
// Upload carousel image - middleware fileUpload pour champ 'carousel'
// Bannières de la page d'accueil : gestion réservée à l'admin plateforme.
// La modification accepte un formulaire multipart, image facultative.
__routesServices.post("/carousel/add", cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.carousel, __controllerServices.addcarousel)
__routesServices.put("/carousel/:id_carousel", cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.carouselOptionnel, __controllerServices.update)
__routesServices.delete("/carousel/:id_carousel", cooperativeIsolation.platformAdminOnly, __controllerServices.deletecarousel)