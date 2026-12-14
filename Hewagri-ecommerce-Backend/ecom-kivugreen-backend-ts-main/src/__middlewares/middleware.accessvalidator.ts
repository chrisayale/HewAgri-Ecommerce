import dotenv from 'dotenv';
import { Request, NextFunction, Response } from 'express'
import { exludedRoutes, isMarketplaceRoute, isOptionalAuthRoute, onDecodeJWT, onVerify } from './middleware.cookies';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { log } from 'console';

dotenv.config();

const { APP_CONNEXIONTOAPPWEB, APP_CONNEXIONTOAPPMOB } = process.env;

if (!APP_CONNEXIONTOAPPMOB || !APP_CONNEXIONTOAPPWEB)
    throw Error("Connexion from web or mobile missing !");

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
                    return next();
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
                        return next();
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
                        return next();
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
                            return next();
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
