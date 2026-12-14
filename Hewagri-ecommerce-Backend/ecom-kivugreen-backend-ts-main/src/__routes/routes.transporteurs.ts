import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { __controllerTransporteurs } from '../__controllers/controller.transporteurs'
import express from 'express'

export const __routesTransporteurs = express.Router();

__routesTransporteurs.get("/list", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.list)
// Sélection pour le transfert POS (voir controller.preparationscommande.ts) - tout authentifié.
__routesTransporteurs.get("/list/actifs", __controllerTransporteurs.listActifs)
__routesTransporteurs.put("/transporteur/:idtransporteur", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.update)
__routesTransporteurs.delete("/transporteur/:idtransporteur", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.delete)

// Demande PUBLIQUE "Devenir transporteur" - whitelisted dans middleware.cookies.ts.
__routesTransporteurs.post("/transporteur/demande", __controllerTransporteurs.demande)
__routesTransporteurs.put("/transporteur/:idtransporteur/rejeter", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.rejeter)
__routesTransporteurs.put("/transporteur/:idtransporteur/statut", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.activerDesactiver)
// Création du compte de connexion (PIN + SMS) - réservée au super_admin.
__routesTransporteurs.put("/transporteur/:idtransporteur/creercompte", cooperativeIsolation.superAdminOnly, __controllerTransporteurs.creerCompte)

// Espace transporteur (e-commerce) : tout authentifié, résolu via
// id_responsable=currentuser.__id dans le contrôleur.
__routesTransporteurs.get("/transporteur/moncompte", __controllerTransporteurs.moncompte)
__routesTransporteurs.get("/transporteur/mestrajets", __controllerTransporteurs.mesTrajets)
