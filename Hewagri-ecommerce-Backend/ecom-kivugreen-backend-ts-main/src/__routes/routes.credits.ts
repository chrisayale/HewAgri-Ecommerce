import { creditModelValidator, onValidate } from "../__middlewares/middleware.datavalidator"
import { cooperativeIsolation } from "../__middlewares/middleware.cooperativeIsolation"
import { __controllersCredits } from "../__controllers/controller.credits"
import { __controllersDossiersCredit } from "../__controllers/controller.dossierscredit"
import express from "express"

export const __routesCredits = express.Router()

// NOTE: /credit/validate/:id_credit and /credit/changestatus/:id_credit are
// intentionally NOT coop-isolated: they are bank-side actions (the bank
// responsible validates credits across cooperatives), not coop-scoped ones.
// SECURITY : /list et /bystatus n'avaient AUCUNE isolation (tout
// utilisateur authentifié voyait les crédits de TOUTES les coopératives) -
// listFilter injecte req.cooperativeFilter, voir controller.credits.ts.
__routesCredits.get("/list", cooperativeIsolation.listFilter, __controllersCredits.list)
__routesCredits.get("/referentiel/motifs-garanties", __controllersCredits.referentielMotifsGaranties)
__routesCredits.post("/credit/add", onValidate(creditModelValidator),__controllersCredits.add)
__routesCredits.put("/credit/validate/:id_credit",__controllersCredits.validate)
__routesCredits.put("/credit/changestatus/:id_credit",__controllersCredits.changestatus)
__routesCredits.get("/bystatus/:status", cooperativeIsolation.listFilter, __controllersCredits.listbystatus)
// Espace banque (e-commerce) : liste/dashboard cross-coopérative, résolus
// via id_responsable (currentuser.__id) dans le contrôleur - jamais via
// listFilter (coop-scopé, incompatible avec une banque).
__routesCredits.get("/banque/list", __controllersCredits.listPourBanque)
__routesCredits.get("/banque/dashboard", __controllersCredits.dashboardBanque)
__routesCredits.get("/banque/credit/:id_credit", __controllersCredits.detailPourBanque)
__routesCredits.get("/banque/credit/:id_credit/piece/:code", __controllersCredits.pieceDossierBanque)
__routesCredits.post("/banque/credit/:id_credit/emission", __controllersCredits.emissionDossierBanque)
__routesCredits.put("/banque/credit/:id_credit/decision", __controllersCredits.decisionBanque)
// SECURITY : réservé au membre concerné ou à un responsable de SA
// coopérative (financialMemberAccess) - pas à n'importe quel utilisateur
// authentifié d'une AUTRE coopérative.
__routesCredits.get("/bymember/:id_member/:status", cooperativeIsolation.financialMemberAccess('id_member'), __controllersCredits.listbyuserandbystatus)
__routesCredits.get("/bymember/:id_member", cooperativeIsolation.financialMemberAccess('id_member'), __controllersCredits.listbyuser)
__routesCredits.get("/bymembercard/:id_card",__controllersCredits.listbyidcarduser)
__routesCredits.get("/bycooperative/:id_cooperative/:status", cooperativeIsolation.ownCooperativeParam(), __controllersCredits.listbycooperativeandbystatus)
__routesCredits.get("/bycooperative/:id_cooperative", cooperativeIsolation.ownCooperativeParam(), __controllersCredits.listbycooperative)
__routesCredits.put("/credit/:idcredit", cooperativeIsolation.resource('Credits'), __controllersCredits.update)
__routesCredits.delete("/credit/:idcredit", cooperativeIsolation.resource('Credits'), __controllersCredits.delete)
// NOTE: pas de middleware d'isolation générique ici non plus - l'autorisation
// dépend de type_credit (banque vs coopérative), gérée dans le contrôleur
// comme validate()/changestatus() ci-dessus.
__routesCredits.put("/credit/:idcredit/remboursement", __controllersCredits.updateRemboursement)

// Mapping DB -> dossier de crédit (bloc credits_anterieurs uniquement -
// voir helper.dossierscredit.ts).
// SECURITY: ces endpoints exposent un historique financier - memberByUserId()/
// ownCooperativeParam() seules ne vérifient que l'appartenance à la
// coopérative, pas le rôle (un agent/livreur ou un client de la même coop
// aurait pu les consulter). financialMemberAccess()/requireManagementRole()
// corrigent ça : le membre concerné lui-même, ou un responsable (manager/
// admin/super_admin) de la coopérative - jamais un rôle non-gestion sur les
// données d'un AUTRE membre.
__routesCredits.get("/historique/membre/:id_membre", cooperativeIsolation.financialMemberAccess(), __controllersCredits.dossierCreditsAnterieursMembre)
__routesCredits.get("/historique/cooperative/:id_cooperative", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam(), __controllersCredits.dossierCreditsAnterieursCooperative)

// Indicateurs de gouvernance/remboursement interne réellement calculables
// pour une coopérative - voir controller.dossierscredit.ts.
__routesCredits.get("/gouvernance/cooperative/:id_cooperative", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam(), __controllersDossiersCredit.indicateursCooperative)

// Brouillon de dossier complet - voir controller.dossierscredit.ts.
__routesCredits.get("/dossier/membre/:id_membre", cooperativeIsolation.financialMemberAccess(), __controllersDossiersCredit.brouillonMembre)
__routesCredits.get("/dossier/cooperative/:id_cooperative", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam(), __controllersDossiersCredit.brouillonCooperative)

// Génération finale (JSON/HTML/PDF) via kivugreen_rapport_credit - même
// protection (rôle + isolation) que les brouillons ci-dessus, puisque c'est
// la même donnée, simplement complétée. Voir helper.kivugreenRapport.ts.
__routesCredits.post("/dossier/membre/:id_membre/generer", cooperativeIsolation.financialMemberAccess(), __controllersDossiersCredit.genererDossierMembre)
__routesCredits.post("/dossier/cooperative/:id_cooperative/generer", cooperativeIsolation.requireManagementRole, cooperativeIsolation.ownCooperativeParam(), __controllersDossiersCredit.genererDossierCooperative)

// Vérification PUBLIQUE (whitelisted dans middleware.cookies.ts) d'un
// dossier déjà généré - consultée par la banque via le QR code du PDF,
// sans compte sur la plateforme. Ne renvoie jamais les données financières
// complètes, voir controller.dossierscredit.ts.
__routesCredits.get("/dossier/verifier", __controllersDossiersCredit.verifierDossier)