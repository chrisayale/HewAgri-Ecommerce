import { log } from 'console'
import { __controllerRoles } from '../__controllers/controller.roles'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesRoles = express.Router();

// SECURITY: none of these had any role check - any authenticated user
// (including role 5 "client") could call PUT /role/addtouser with their own
// id_user and id_roles:[1] and self-promote to super_admin. Defining what
// roles exist and who holds them must stay super_admin-only.
__routesRoles.get('/list', cooperativeIsolation.requireManagementRole, __controllerRoles.list)
__routesRoles.put('/role/addtouser', cooperativeIsolation.superAdminOnly, __controllerRoles.addtouser)
__routesRoles.put('/role/removetouser', cooperativeIsolation.superAdminOnly, __controllerRoles.removeroletouser)
__routesRoles.post('/role/add', cooperativeIsolation.superAdminOnly, __controllerRoles.add)
__routesRoles.put('/role/:id', cooperativeIsolation.superAdminOnly, __controllerRoles.update)
__routesRoles.delete('/role/:id', cooperativeIsolation.superAdminOnly, __controllerRoles.delete)
