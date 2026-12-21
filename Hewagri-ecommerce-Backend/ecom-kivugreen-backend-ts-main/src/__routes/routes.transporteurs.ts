import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { __controllerTransporteurs } from '../__controllers/controller.transporteurs'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { ipClient } from '../__middlewares/middleware.ratelimit'

export const __routesTransporteurs = express.Router();

__routesTransporteurs.get("/list", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.list)
// Sélection pour le transfert POS (voir controller.preparationscommande.ts) - tout authentifié.
__routesTransporteurs.get("/list/actifs", __controllerTransporteurs.listActifs)
// Le transporteur connecté modifie ses informations et ses trajets. Déclarée
// AVANT /transporteur/:idtransporteur (réservée à l'admin), sinon Express
// prendrait « moncompte » pour un identifiant.
__routesTransporteurs.put("/transporteur/moncompte", __controllerTransporteurs.modifierMonCompte)
// Mettre un de ses trajets en pause (pas de véhicule…) ou le réactiver.
__routesTransporteurs.put("/transporteur/moncompte/trajet", __controllerTransporteurs.basculerMonTrajet)
__routesTransporteurs.put("/transporteur/:idtransporteur", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.update)
__routesTransporteurs.delete("/transporteur/:idtransporteur", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.delete)

// Demande PUBLIQUE "Devenir transporteur" - whitelisted dans middleware.cookies.ts.
// Anti-spam : 5 demandes par quart d'heure et par adresse IP.
const limiteDemandes = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => ipClient(req),
    standardHeaders: false,
    legacyHeaders: false,
    message: { status: 429, message: 'Too Many Requests', data: "Trop de demandes en peu de temps. Réessayez dans quelques minutes." },
})
__routesTransporteurs.post("/transporteur/demande", limiteDemandes, __controllerTransporteurs.demande)
__routesTransporteurs.put("/transporteur/:idtransporteur/rejeter", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.rejeter)
__routesTransporteurs.put("/transporteur/:idtransporteur/statut", cooperativeIsolation.platformAdminOnly, __controllerTransporteurs.activerDesactiver)
// Création du compte de connexion (PIN + SMS) - réservée au super_admin.
__routesTransporteurs.put("/transporteur/:idtransporteur/creercompte", cooperativeIsolation.superAdminOnly, __controllerTransporteurs.creerCompte)

// Espace transporteur (e-commerce) : tout authentifié, résolu via
// id_responsable=currentuser.__id dans le contrôleur.
__routesTransporteurs.get("/transporteur/moncompte", __controllerTransporteurs.moncompte)
__routesTransporteurs.get("/transporteur/mestrajets", __controllerTransporteurs.mesTrajets)
