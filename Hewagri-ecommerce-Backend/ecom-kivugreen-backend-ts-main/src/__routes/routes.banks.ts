import { bankModelValidator, onValidate } from '../__middlewares/middleware.datavalidator';
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { __controllerBanks } from '../__controllers/controller.banks'
import express from 'express'
import { limiterSignin } from '../__middlewares/middleware.ratelimit'

export const __routesBanks = express.Router();

// SECURITY : ces routes de gestion (add/update/delete) n'avaient aucun
// contrôle de rôle - n'importe quel utilisateur authentifié pouvait créer/
// modifier/supprimer une banque partenaire. Réservé à platformAdminOnly
// (super_admin/admin), même logique que routes.configurations.ts.
__routesBanks.get("/list", cooperativeIsolation.platformAdminOnly, __controllerBanks.list)
// Sélection pour la demande de crédit (POS + espace agriculteur) - tout authentifié.
__routesBanks.get("/list/actifs", __controllerBanks.listActives)
__routesBanks.post("/bank/add", cooperativeIsolation.platformAdminOnly, onValidate(bankModelValidator), __controllerBanks.add)
__routesBanks.put("/bank/:idbank", cooperativeIsolation.platformAdminOnly, __controllerBanks.update)
__routesBanks.delete("/bank/:idbank", cooperativeIsolation.platformAdminOnly, __controllerBanks.delete)

// Demande PUBLIQUE de partenariat - whitelisted dans middleware.cookies.ts.
__routesBanks.post("/bank/demande", __controllerBanks.demande)
// Suivi PUBLIC de la demande (e-mail + téléphone) - whitelisted aussi.
__routesBanks.get("/bank/demande/suivi", __controllerBanks.suiviDemande)
// Connexion de l'espace banque e-commerce (identifiant + code PIN), publique et limitée en fréquence.
__routesBanks.post("/bank/connexion", limiterSignin as any, __controllerBanks.connexion)
__routesBanks.put("/bank/:idbank/rejeter", cooperativeIsolation.platformAdminOnly, __controllerBanks.rejeter)
__routesBanks.put("/bank/:idbank/statut", cooperativeIsolation.platformAdminOnly, __controllerBanks.activerDesactiver)
// Création du compte de connexion (PIN + SMS) - réservée au super_admin
// (consigne explicite), contrairement au reste de la gestion (admin+super_admin).
__routesBanks.put("/bank/:idbank/creercompte", cooperativeIsolation.superAdminOnly, __controllerBanks.creerCompte)

// Espace banque (e-commerce) : profil de SA PROPRE banque, résolu via
// id_responsable=currentuser.__id dans le contrôleur - tout authentifié.
__routesBanks.get("/bank/moncompte", __controllerBanks.moncompte)
// Scan QR carte coopérative/agriculteur (fiche d'aide à la décision de
// crédit) - réservé à une banque authentifiée, vérifié dans le contrôleur.
__routesBanks.get("/bank/scan/:code", __controllerBanks.scanQr)
