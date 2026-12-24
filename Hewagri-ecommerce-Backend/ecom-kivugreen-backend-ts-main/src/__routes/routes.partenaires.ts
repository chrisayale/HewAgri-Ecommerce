import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { __controllerPartenaires } from '../__controllers/controller.partenaires'
import { __controllerVitrine } from '../__controllers/controller.vitrine'
import { createFileUploadMiddleware } from '../__middlewares/middleware.fileupload'
import { MAX_LOGO } from '../__helpers/helper.vitrine'
import express from 'express'

export const __routesPartenaires = express.Router();

// Partenaires affichés sur l'e-commerce, banques comprises. /en-ligne est
// ouverte sans compte : isOptionalAuthRoute dans middleware.cookies.ts.
const logo = createFileUploadMiddleware({ maxFileSize: MAX_LOGO })
__routesPartenaires.get("/en-ligne", __controllerVitrine.enLigne)
__routesPartenaires.get("/vitrine", cooperativeIsolation.platformAdminOnly, __controllerVitrine.adminListe)
__routesPartenaires.put("/vitrine/:genre/:id", cooperativeIsolation.platformAdminOnly, ...logo, __controllerVitrine.adminEnregistrer)
__routesPartenaires.put("/vitrine/:genre/:id/visibilite", cooperativeIsolation.platformAdminOnly, __controllerVitrine.adminVisibilite)

__routesPartenaires.get("/list", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.list)
__routesPartenaires.post("/partenaire/add", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.add)
__routesPartenaires.put("/partenaire/:idpartenaire", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.update)
__routesPartenaires.delete("/partenaire/:idpartenaire", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.delete)

// Demande PUBLIQUE de partenariat - whitelisted dans middleware.cookies.ts.
__routesPartenaires.post("/partenaire/demande", __controllerPartenaires.demande)
__routesPartenaires.put("/partenaire/:idpartenaire/rejeter", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.rejeter)
__routesPartenaires.put("/partenaire/:idpartenaire/statut", cooperativeIsolation.platformAdminOnly, __controllerPartenaires.activerDesactiver)
// Validation + création de compte (PIN + SMS si téléphone fourni) - réservée
// au super_admin, même logique que routes.banks.ts creerCompte.
__routesPartenaires.put("/partenaire/:idpartenaire/valider", cooperativeIsolation.superAdminOnly, __controllerPartenaires.validerEtCreerCompte)
