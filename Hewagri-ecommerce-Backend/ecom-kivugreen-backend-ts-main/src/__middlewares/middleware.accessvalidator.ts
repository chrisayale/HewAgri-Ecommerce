import dotenv from 'dotenv';
import { Request, NextFunction, Response } from 'express'
import { exludedRoutes, isMarketplaceRoute, isOptionalAuthRoute, onDecodeJWT, onVerify } from './middleware.cookies';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { log } from 'console';
import { COOP_DESACTIVEE, cooperativeDuJeton, cooperativeDuResponsable, estAdministrateur } from '../__helpers/helper.cooperativeactive';

dotenv.config();

const { APP_CONNEXIONTOAPPWEB, APP_CONNEXIONTOAPPMOB } = process.env;

if (!APP_CONNEXIONTOAPPMOB || !APP_CONNEXIONTOAPPWEB)
    throw Error("Connexion from web or mobile missing !");

// Les jetons émis avant que la connexion n'y signe `id_cooperative` (voir
// controller.users.ts) n'ont pas ce champ, alors que tout le contrôle
// d'isolation (cooperativeIsolation, cartesmembres, profilcooperatif...) le
// lit dans currentuser. Pour un responsable (rôles 1/2/3) sans coopérative
// dans son jeton, on la résout côté serveur (coopérative dont il est
// id_responsable) - jamais depuis une valeur fournie par le client.
//
// Le statut est relu à chaque requête : un jeton émis avant la désactivation
// d'une coopérative ne doit plus rien permettre. On refuse la requête plutôt
// que de retirer seulement id_cooperative, car certaines listes ne seraient
// alors plus filtrées. `publique` : la page reste consultable, comme un invité.
const completerCooperative = async (req: Request, res: Response, next: NextFunction, publique = false) => {
    const currentuser = (req as any).currentuser;
    const roles: number[] = Array.isArray(currentuser?.roles) ? currentuser.roles : [];
    const responsable = Boolean(currentuser?.__id) && roles.some((r: number) => [1, 2, 3].includes(r));
    if (!currentuser || (!currentuser.id_cooperative && !responsable)) return next();
    try {
        const coop = currentuser.id_cooperative
            ? await cooperativeDuJeton(currentuser.id_cooperative)
            : await cooperativeDuResponsable(currentuser.__id);
        if (coop.desactivee) {
            if (!publique && !estAdministrateur(roles)) return Responder(res, HttpStatusCode.Forbidden, COOP_DESACTIVEE);
            delete currentuser.id_cooperative;
        } else if (coop.id) currentuser.id_cooperative = coop.id;
    } catch (error) {
        log('Statut de la coopérative non vérifié :', (error as any)?.message);
        return Responder(res, HttpStatusCode.ServiceUnavailable, "Service momentanément indisponible. Réessayez dans un instant.");
    }
    next();
};

export const accessValidator = (req: Request, res: Response, next: NextFunction) => {
    let { headers, url }: any = req as any;

    // isMarketplaceRoute/isOptionalAuthRoute font leur propre matching exact
    // (regex complètes) - vérifiées sur l'URL BRUTE, AVANT la troncature
    // "/list" ci-dessous (qui réduirait sinon /commandes/list/bytransaction/:id
    // à /commandes/list, un chemin beaucoup trop large à rendre public).
    const rawUrl = String(url).includes("?") ? String(url).substring(0, String(url).indexOf("?")) : String(url);
    if (isMarketplaceRoute({ route: rawUrl })) return next()

    // Passage de commande / suivi public : jamais bloqué faute de token
    // (achat invité), mais un token valide fourni est quand même décodé
    // (achat avec un compte existant - agriculteur, banque partenaire,
    // client, peu importe son rôle, voir Services.placecommande).
    if (isOptionalAuthRoute({ route: rawUrl })) {
        if (headers && ((headers as any).hasOwnProperty(APP_CONNEXIONTOAPPWEB) || (headers as any).hasOwnProperty(APP_CONNEXIONTOAPPMOB))) {
            const authorization = String(headers[APP_CONNEXIONTOAPPWEB]);
            const _isfrom_mob = String(headers[APP_CONNEXIONTOAPPMOB]);

            if (_isfrom_mob && _isfrom_mob !== undefined && _isfrom_mob !== null && _isfrom_mob !== "undefined") {
                const [_, token] = _isfrom_mob.split(" ")
                const { decoded, token: astoken } = onDecodeJWT({ encoded: token });
                if (astoken !== null && decoded !== null) {
                    (req as any).currentuser = { ...decoded as any };
                    return completerCooperative(req, res, next, true);
                }
                return Responder(res, HttpStatusCode.Unauthorized, "Your Token has expired !")
            }

            if (authorization && authorization.includes("Bearer ")) {
                return onVerify({
                    token: authorization.split(" ")[1].trim(),
                    next, req, res
                }, (err: any, done: any) => {
                    if (done) {
                        (req as any).currentuser = { ...done };
                        return completerCooperative(req, res, next, true);
                    }
                    return Responder(res, HttpStatusCode.Unauthorized, "Your Token has expired !")
                })
            }
        }
        // Aucun header d'authentification reconnu : mode invité, laissé
        // passer SANS req.currentuser (voir Services.placecommande).
        return next()
    }

    // Troncature historique pour le whitelisting EXACT par exludedRoutes
    // (ex. /produits/list/bystate/4 -> /produits/list) - jamais appliquée
    // aux deux vérifications ci-dessus, qui matchent leurs propres chemins
    // précisément via regex sur rawUrl.
    url = String(url).includes("/list") ? String(url).substring(0, String(url).lastIndexOf("/list") + 5) : url;
    url = String(url).includes("?") ? String(url).substring(0, String(url).indexOf("?")) : String(url);

    if (headers && url) {
        if (exludedRoutes.indexOf(url) === -1) {
            if ((headers && headers.hasOwnProperty(APP_CONNEXIONTOAPPWEB)) || (headers && headers.hasOwnProperty(APP_CONNEXIONTOAPPMOB))) {

                const authorization = String(headers[APP_CONNEXIONTOAPPWEB]);
                const _isfrom_mob = String(headers[APP_CONNEXIONTOAPPMOB]);

                if (_isfrom_mob && _isfrom_mob !== undefined && _isfrom_mob !== null && _isfrom_mob !== "undefined") {
                    const [_, token] = _isfrom_mob.split(" ")
                    const { decoded, token: astoken } = onDecodeJWT({ encoded: token });
                    if (astoken !== null && decoded !== null) {
                        (req as any).currentuser = { ...decoded as any };
                        return completerCooperative(req, res, next);
                    } else {
                        return Responder(res, HttpStatusCode.Unauthorized, "Your Token has expired !")
                    }
                }

                if (authorization && authorization.includes("Bearer ")) {
                    onVerify({
                        token: authorization.split(" ")[1].trim(),
                        next,
                        req,
                        res
                    }, (err: any, done: any) => {
                        if (done) {
                            (req as any).currentuser = { ...done };
                            return completerCooperative(req, res, next);
                        } else {
                            return Responder(res, HttpStatusCode.Unauthorized, "Your Token has expired !")
                        }
                    })
                } else return Responder(res, HttpStatusCode.Unauthorized, "Your don't have access to this ressource !")
            } else {
                return Responder(res, HttpStatusCode.Unauthorized, "Your don't have access to this ressource !")
            }
        } else {
            return next()
        }
    } else return Responder(res, HttpStatusCode.Unauthorized, "Your don't have access to this ressource !")
}
