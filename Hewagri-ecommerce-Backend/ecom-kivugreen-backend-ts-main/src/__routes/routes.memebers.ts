import { __controllerMembers } from '../__controllers/controller.members'
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation'
import express from 'express'

export const __routesMembers = express.Router()

__routesMembers.get("/list", cooperativeIsolation.listFilter, __controllerMembers.list)
__routesMembers.get("/list/bycooperative/:idcooperative", cooperativeIsolation.ownCooperativeParam('idcooperative'), __controllerMembers.listbycooperative)
// Liste volontairement TOUS les membres SAUF ceux de idcooperative (usage
// transverse) - réservée au super_admin, ce n'est pas un endpoint Coop Admin.
__routesMembers.get("/list/byothercooperatives/:idcooperative", cooperativeIsolation.superAdminOnly, __controllerMembers.listbyothercooperative)

// Multi-appartenance (enrôlement POS, flux "Oui") : identifier un
// agriculteur déjà enregistré ailleurs par carte (scan QR) ou téléphone, et
// le rattacher comme membre SECONDAIRE à la coopérative courante sans
// jamais recréer son profil ni toucher sa coopérative principale (voir
// helper.multiappartenance.ts). Pas de superAdminOnly ici : contrairement à
// listbyothercooperative (liste globale), un agent/manager agit ici sur UN
// membre précis dont il a physiquement la carte ou le numéro.
__routesMembers.get("/identite", __controllerMembers.identite)
__routesMembers.post("/attacher", __controllerMembers.attacher)

// Profil membre détaillé (POS - responsable de coopérative - OU espace
// agriculteur E-commerce - self-access) : isolation vérifiée DANS le
// contrôleur lui-même (PAS requireManagementRole : bloquerait un
// agriculteur, rôle 4/5, consultant SON PROPRE profil).
__routesMembers.get("/:id_membre/profilcooperatif", __controllerMembers.profilcooperatif)

// "Mes coopératives" (espace agriculteur E-commerce) - self-access strict,
// vérifié dans le contrôleur lui-même (PAS requireManagementRole : un
// client/agriculteur, rôle 5, doit pouvoir consulter SA PROPRE liste).
__routesMembers.get("/mescooperatives/:id_membre", __controllerMembers.mesCooperatives)