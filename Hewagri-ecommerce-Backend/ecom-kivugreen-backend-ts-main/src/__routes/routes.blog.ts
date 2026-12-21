import express from 'express'
import { __controllerBlog } from '../__controllers/controller.blog'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'

export const __routesBlog = express.Router()

// Public (page kivugreen.cd/blog, voir middleware.cookies.ts isOptionalAuthRoute).
__routesBlog.get('/', __controllerBlog.listePublique)
__routesBlog.get('/article/:slug', __controllerBlog.detailPublique)
// Rédaction : super_admin / admin plateforme uniquement.
__routesBlog.get('/admin/list', cooperativeIsolation.platformAdminOnly, __controllerBlog.listeAdmin)
__routesBlog.post('/admin/article', cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.product, __controllerBlog.ajouter)
__routesBlog.put('/admin/article/:id', cooperativeIsolation.platformAdminOnly, ...fileUploadMiddlewares.product, __controllerBlog.modifier)
__routesBlog.delete('/admin/article/:id', cooperativeIsolation.platformAdminOnly, __controllerBlog.supprimer)
