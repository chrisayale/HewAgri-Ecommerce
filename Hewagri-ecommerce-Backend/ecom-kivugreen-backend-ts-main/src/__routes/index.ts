import express, { Request, Response } from "express";
import { __routesUsers } from "./routes.users";
import { __routesRoles } from "./routes.roles";
import { __routesServices } from "./routes.services";
import { __routesCooperatives } from "./routes.cooperatives";
import { __routesProvinces } from "./routes.provinces";
import { __routesTerritoires } from "./routes.territoires";
import { __routesProduits } from "./routes.produits";
import { __routesCategories } from "./routes.categories";
import { __routesSouscategories } from "./routes.souscategories";
import { __rouetesUnities } from "./routes.unitiesmesures";
import { __routesStocks } from "./routes.stocks";
import { __routesMarketplace } from "./routes.marketplace";
import { __routesCommandes } from "./routes.commandes";
import { __routesConfigurations } from "./routes.configurations";
import { __routesVillages } from "./routes.villages";
import { __routesTypelivraison } from "./routes.typelivraisons";
import { __routesAssets } from "./routes.assets";
import { __routesBanks } from "./routes.banks";
import { __routesPartenaires } from "./routes.partenaires";
import { __routesTransporteurs } from "./routes.transporteurs";
import { __routesDiffusions } from "./routes.diffusions";
import { __routesPreparationsCommande } from "./routes.preparationscommande";
import { __routesReversements } from "./routes.reversements";
import { __routesRetributions } from "./routes.retributions";
import { __routesControleQualite } from "./routes.controlequalite";
import { __routesLivraisons } from "./routes.livraisons";
import { __routesFraisTransfert } from "./routes.fraistransfert";
import { __routesZonesLivraison } from "./routes.zoneslivraison";
import { __routesCentres } from "./routes.centres";
import { __routesDemandesAchat } from "./routes.demandesachat";
import { __routesEmballages } from "./routes.emballages";
import { __routesBlog } from "./routes.blog";
import { __routesContact } from "./routes.contact";
import { __routesCredits } from "./routes.credits";
import { __routesCategcoope } from "./routes.categcooperatives";
import { __routesMembers } from "./routes.memebers";
import { __routesPayements } from "./routes.payements";
import { __routesStatistiques } from "./routes.statistiques";
import { __routesParcelles } from "./routes.parcelles";
import { __routesFormalisation } from "./routes.formalisation";
import { __routesAnnonces } from "./routes.annonces";
import { __routesIntrants } from "./routes.intrants";
import { __routesHewagriAI } from "./routes.hewagriai";
import { __routesMeteo } from "./routes.meteo";
import { __routesVentesDirectes } from "./routes.ventesdirectes";
import { __routesAssistant } from "./routes.assistant";
import __routesLocalities from "./routes.localities";
import { __routesPays } from "./routes.pays";
import { __routesChefferies } from "./routes.chefferies";
import { __routesGroupements } from "./routes.groupements";
import { __routesCartesMembres } from "./routes.cartesmembres";
import { __routesCarteCooperative } from "./routes.cartecooperative";
import { __routesDepensesProduction } from "./routes.depensesproduction";
import { log } from "console";

export const routes = express.Router();

routes.use('/users', __routesUsers)
routes.use('/roles', __routesRoles)
routes.use('/services', __routesServices)
routes.use('/cooperatives', __routesCooperatives)
routes.use('/provinces', __routesProvinces)
routes.use('/territoires', __routesTerritoires)
routes.use('/produits', __routesProduits)
routes.use('/categories', __routesCategories)
routes.use('/souscategories', __routesSouscategories)
routes.use('/unities', __rouetesUnities)
routes.use('/stocks', __routesStocks)
routes.use('/marketplace', __routesMarketplace)
routes.use('/commandes', __routesCommandes)
routes.use('/configurations', __routesConfigurations)
routes.use('/villages', __routesVillages)
routes.use('/typeslivraisons', __routesTypelivraison)
routes.use('/banks', __routesBanks)
routes.use('/partenaires', __routesPartenaires)
routes.use('/transporteurs', __routesTransporteurs)
routes.use('/diffusions', __routesDiffusions)
routes.use('/preparationscommande', __routesPreparationsCommande)
routes.use('/reversements', __routesReversements)
routes.use('/retributions', __routesRetributions)
routes.use('/controlequalite', __routesControleQualite)
routes.use('/livraisons', __routesLivraisons)
routes.use('/fraistransfert', __routesFraisTransfert)
routes.use('/zoneslivraison', __routesZonesLivraison)
routes.use('/centres', __routesCentres)
routes.use('/demandesachat', __routesDemandesAchat)
routes.use('/emballages', __routesEmballages)
routes.use('/blog', __routesBlog)
routes.use('/contact', __routesContact)
routes.use('/credits', __routesCredits)
routes.use('/coopeccategs', __routesCategcoope)
routes.use('/members', __routesMembers)
routes.use('/payements', __routesPayements)
routes.use('/statistiques', __routesStatistiques)
routes.use('/parcelles', __routesParcelles)
routes.use('/formalisation', __routesFormalisation)
routes.use('/annonces', __routesAnnonces)
routes.use('/intrants', __routesIntrants)
routes.use('/hewagriai', __routesHewagriAI)
routes.use('/meteo', __routesMeteo)
routes.use('/ventesdirectes', __routesVentesDirectes)
routes.use('/assistant', __routesAssistant)
routes.use('/localities', __routesLocalities)
routes.use('/pays', __routesPays)
routes.use('/chefferies', __routesChefferies)
routes.use('/groupements', __routesGroupements)
routes.use('/cartesmembres', __routesCartesMembres)
routes.use('/cartecooperative', __routesCarteCooperative)
routes.use('/depensesproduction', __routesDepensesProduction)

routes.use("/", __routesAssets)


