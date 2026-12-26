import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import base64 from 'base-64';
import { log } from 'console';

dotenv.config();

const { APP_APAPPACCESKEY: APPAPIKEY, APP_COOKIESNAME: APPCOOKIESNAME } = process.env;

if (!APPAPIKEY || !APPCOOKIESNAME)
    throw Error("The variables APPAPIKEY or APPCOOKIESNAME is not defined in environement variable !")

// SECURITY: "/users/user/refreshtoken" (and its /api/ variant below) used to
// be whitelisted here even though no such route exists in routes.users.ts -
// dead entries removed. There is currently no refresh-token endpoint at all
// (see controller.users.ts auth()/signin() for the actual expiresIn values);
// implementing one is a separate product/architecture decision, not a bug
// fix - re-add the whitelist entry ONLY alongside a real, reviewed handler.
export const exludedRoutes: string[] = [
    "/categories/list",
    "/produits/list",
    "/users/user/verify",
    "/users/user/auth/bank",
    "/banks/bank/connexion",
    "/formalisation/connexion",
    "/users/user/resetpassword",
    "/configurations/get",
    "/configurations/maintenance",
    "/users/user/recoverypassword",
    "/users/user/resendcode",
    "/villages/byterritory",
    // "/user/changepassword",
    "/users/user/signin",
    "/services/carousels",
    "/users/user/signup",
    "/users/user/auth",
    // "/marketplace/commande",
    "/marketplace",
    "/provinces/list",
    "/villages/list",
    "/territoires/list",
    // "/marketplace/command",
    "/cooperatives/list",
    // "/stocks/list" n'est PAS public : cooperativeIsolation.listFilter a
    // besoin de l'utilisateur (super_admin = tout, sinon sa coopérative) ;
    // exclu ici, le jeton n'était jamais lu et la liste répondait 403 à tous.
    "/stocks/stock",
    "/typeslivraisons/list",
    "/services/service/newsletters",
    "/payements/payement/makepayement",
    "/payements/payement/webhook",
    // Vérification publique d'un dossier de crédit déjà généré (ref+empreinte
    // seulement, aucune donnée financière complète) - consultée par une
    // banque sans compte sur la plateforme, via le QR code du PDF. Voir
    // controller.dossierscredit.ts verifierDossier().
    "/credits/dossier/verifier",
    // Authentification/accès coopérative par code PIN (ex. mobile POS) -
    // c'est elle-même le mécanisme d'authentification, donc nécessairement
    // accessible sans JWT au préalable, comme /users/user/auth/bank. Voir
    // controller.cooperatives.ts verifierPin().
    "/cooperatives/cooperative/verifierpin",
    // Demandes publiques de partenariat (banque/autre) - à valider par le
    // super_admin, voir controller.banks.ts/controller.partenaires.ts.
    "/banks/bank/demande",
    "/banks/bank/demande/suivi",
    "/partenaires/partenaire/demande",
    "/transporteurs/transporteur/demande",
    // Connexion rapide par scan de carte membre + code PIN - voir
    // controller.users.ts loginparcarte().
    "/users/user/loginparcarte",
    // Connexion par numéro + code PIN, et création du PIN par code SMS -
    // controller.users.ts signinpin()/demandercodepin()/definirpinparcode().
    "/users/user/signinpin",
    "/users/user/pin/demandercode",
    "/users/user/pin/definir",
    // Connexion POS coopérative par code PIN - controller.users.ts authcooperative().
    "/users/user/auth/cooperative",
    // API prefixed routes
    "/api/categories/list",
    "/api/produits/list",
    "/api/users/user/verify",
    "/api/users/user/auth/bank",
    "/api/banks/bank/connexion",
    "/api/formalisation/connexion",
    "/api/users/user/resetpassword",
    "/api/configurations/get",
    "/api/configurations/maintenance",
    "/api/users/user/recoverypassword",
    "/api/users/user/resendcode",
    "/api/villages/byterritory",
    "/api/users/user/signin",
    "/api/services/carousels",
    "/api/users/user/signup",
    "/api/users/user/auth",
    "/api/marketplace",
    "/api/provinces/list",
    "/api/villages/list",
    "/api/territoires/list",
    "/api/cooperatives/list",
    "/api/stocks/stock",
    "/api/typeslivraisons/list",
    "/api/services/service/newsletters",
    "/api/payements/payement/makepayement",
    "/api/payements/payement/webhook",
    "/api/credits/dossier/verifier",
    "/api/cooperatives/cooperative/verifierpin",
    "/api/banks/bank/demande",
    "/api/banks/bank/demande/suivi",
    "/api/partenaires/partenaire/demande",
    "/api/transporteurs/transporteur/demande",
    "/api/users/user/loginparcarte",
    "/api/users/user/signinpin",
    "/api/users/user/pin/demandercode",
    "/api/users/user/pin/definir",
    "/api/users/user/auth/cooperative"
];

export const isMarketplaceRoute = ({ route }: { route: string }) => {
    const regexPatterns = [
        /^\/marketplace\?page_size=\d+&page_number=\d+$/,
        /^\/marketplace\/by\/keyword\/[^/]+$/,
        /^\/marketplace\/by\/cooperative\/\d+$/,
        /^\/marketplace\/by\/province\/\d+$/,
        /^\/marketplace\/by\/category\/\d+$/,
        /^\/marketplace\/product\/\d+$/
    ];

    return regexPatterns.some(pattern => pattern.test(route));
}

/**
 * Passage de commande SANS compte (mode invité, voir Services.placecommande)
 * et suivi public d'une commande par référence de transaction - jamais
 * un `return next()` aveugle comme isMarketplaceRoute ci-dessus : voir
 * middleware.accessvalidator.ts, qui tente quand même de décoder un token
 * s'il est fourni (achat avec un compte existant), sans jamais bloquer son
 * absence (achat invité).
 */
export const isOptionalAuthRoute = ({ route }: { route: string }) => {
    const regexPatterns = [
        /^\/marketplace\/command$/,
        /^\/marketplace\/command\/retry$/,
        // Devis du panier (lecture seule, aucune donnée personnelle).
        /^\/marketplace\/command\/devis$/,
        // Zones de livraison et tarifs transport (lecture publique).
        /^\/zoneslivraison\/?$/,
        // Lieux connus (centres de collecte, trajets) : aide à la saisie.
        /^\/zoneslivraison\/lieux$/,
        /^\/centres(\/trajets)?\/?$/,
        /^\/demandesachat\/references$/,
        /^\/emballages\/?$/,
        // Facture / bon de livraison d'une commande (accès par référence, comme bytransaction).
        /^\/commandes\/document\/[^/]+$/,
        /^\/commandes\/commande\/add$/,
        /^\/commandes\/commande\/retry$/,
        /^\/commandes\/list\/bytransaction\/[^/]+$/,
        // Suivi du bon de livraison + confirmation d'ouverture par l'acheteur
        // (invité ou connecté) - voir controller.livraisons.ts. La remise
        // (/remise) reste, elle, toujours protégée par JWT (livreur).
        /^\/livraisons\/[^/]+$/,
        /^\/livraisons\/[^/]+\/ouverture$/,
        // Profil public d'une coopérative (page e-commerce /cooperatives/:id) :
        // sans jeton, controller.cooperatives.ts getonebyid ne renvoie qu'une
        // vue publique (aucune donnée personnelle des membres).
        /^\/cooperatives\/cooperative\/\d+$/,
        /^\/cooperatives\/cooperative\/\d+\/vitrine$/,
        // Demande d'adhésion d'une coopérative (bouton « Créer un compte » du
        // POS, avant toute connexion) - toujours statut 'en_attente', à valider
        // par le super_admin ; demande_par renseigné si un jeton est fourni.
        /^\/cooperatives\/cooperative\/demande$/,
        // Blog de l'e-commerce (lecture seule des articles publiés) - la
        // rédaction, sous /blog/admin/..., reste protégée par JWT.
        /^\/blog\/?$/,
        /^\/blog\/article\/[^/]+$/,
        // Annonces (parcelles, matériel agricole) : consultation publique et
        // demande « Devenir annonceur » - controller.annonces.ts.
        /^\/annonces\/publiques(\/\d+)?\/?$/,
        /^\/annonces\/references$/,
        /^\/annonces\/demande$/,
        // Semences et produits phytosanitaires : catalogue, panier, commande et
        // suivi par référence, demande des semenciers - controller.intrants.ts.
        /^\/intrants\/(references|panier|demande|commandes)$/,
        /^\/intrants\/publics(\/[^/]+)?\/?$/,
        /^\/intrants\/commandes\/[^/]+(\/payer)?$/,
        // HewAgri AI : disponibilité, annuaire d'experts et traitements validés.
        /^\/hewagriai\/etat$/,
        /^\/hewagriai\/fiches$/,
        // Météo agricole : recherche d'un lieu et prévisions (une parcelle exige le jeton de son propriétaire).
        /^\/meteo\/(lieux|previsions|culture)$/,
        // Messages reçus par le service WhatsApp local : clé partagée exigée par la route (routes.assistant.ts).
        /^\/assistant\/(message|audio)$/,
        // Partenaires mis en ligne par l'administration (controller.vitrine.ts).
        /^\/partenaires\/en-ligne$/,
        // Formulaire « Nous contacter » (envoi seulement ; la boîte de
        // réception, sous /contact/admin/..., reste protégée par JWT).
        /^\/contact\/message$/,
    ];

    return regexPatterns.some(pattern => pattern.test(route));
}

export const tries = 3;

// JWT lifetime & revocation - current state, for anyone reviewing this:
//
// - `expiresIn` is passed in by each caller in controller.users.ts, not set
//   here. Admin/POS logins (auth, authbank, recoverypassword, verify) use
//   APP_EXIPRES_IN_ADMIN, falling back to '45m'. The e-commerce client
//   signin() uses APP_EXIPRES_IN_ALL, falling back to '45d'. Neither env
//   var is actually defined in .env / .env.production.example (only the
//   unrelated, unread `JWT_EXPIRES_IN="7d"` is), so in practice EVERY token
//   today uses the hardcoded fallback, regardless of what's configured.
//   -> PRODUCT/INFRA DECISION NEEDED: is the 45min/45day asymmetry
//      intentional (short-lived staff sessions vs. long-lived customer
//      convenience)? If so, set APP_EXIPRES_IN_ADMIN/APP_EXIPRES_IN_ALL
//      explicitly per environment; `JWT_EXPIRES_IN` should then be removed
//      or wired in, not left orphaned.
// - There is NO server-side revocation/blacklist and no refresh-token
//   endpoint (see exludedRoutes above: the old refreshtoken whitelist entry
//   was removed as dead - nothing implements it). A leaked/stolen token
//   stays valid for its full lifetime; the only way to invalidate sessions
//   early is to rotate APP_APAPPACCESKEY (which invalidates ALL tokens at
//   once, not just one user's).
//   -> PRODUCT/INFRA DECISION NEEDED: acceptable as-is, or does this need a
//      per-user/per-token revocation mechanism (e.g. a token version or
//      jti blacklist checked in onVerify/onDecodeJWT)?
export const optionsSignin: any = {
    // expiresIn: '14h',
    jwtid: '993'.toString()
};

export const onSignin = async ({ data, expiresIn }: { data: any, expiresIn: string }, cb: Function) => {
    try {
        jwt.sign({
            ...data
        },
            APPAPIKEY,
            { ...optionsSignin, expiresIn },
            (err, encoded) => {
                if (encoded) {
                    let tr: string
                    tr = encoded
                    for (let index = 0; index < tries; index++) {
                        tr = base64.encode(tr)
                    }
                    return cb(err, tr)
                } else {
                    return cb(err, undefined)
                }
            }
        )
    } catch (error) {
        return cb(error, undefined)
    }
};

export const onVerify: Function = async ({ token, req, res, next }: { token: string, req: Request, res: Response, next: NextFunction }, cb: Function) => {
    try {
        let tr: string
        tr = token
        for (let index = 0; index < tries; index++) {
            tr = base64.decode(tr)
        }
        jwt.verify(tr, APPAPIKEY, {}, (err, done) => {
            if (done) {
                return cb(undefined, done)
            } else {
                return cb(err, undefined)
            }
        })
    } catch (error) {
        return cb(error, undefined)
    }
};

export const onDecodeJWT = ({ encoded }: { encoded: string }) => {
    try {
        let tr: string
        tr = encoded
        for (let index = 0; index < tries; index++) {
            tr = base64.decode(tr)
        }
        // SECURITY: the signature must be verified, not just decoded.
        // jwtDecode() alone reads the payload without checking it was signed
        // with APPAPIKEY, which let anyone forge a token (e.g. {roles:[1]})
        // and get through the mobile auth header unchecked.
        const decoded = jwt.verify(tr, APPAPIKEY, {})
        return ({
            token: tr,
            decoded
        })
    } catch (error) {
        return ({
            token: null,
            decoded: null
        })
    }
};

export const Middleware = {
    onVerify,
    onSignin
};
