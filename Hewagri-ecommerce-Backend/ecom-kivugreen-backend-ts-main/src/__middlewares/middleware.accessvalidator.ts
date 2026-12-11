import dotenv from 'dotenv';
import { Request, NextFunction, Response } from 'express'
import { exludedRoutes, isMarketplaceRoute, onDecodeJWT, onVerify } from './middleware.cookies';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { log } from 'console';

dotenv.config();

const { APP_CONNEXIONTOAPPWEB, APP_CONNEXIONTOAPPMOB } = process.env;

if (!APP_CONNEXIONTOAPPMOB || !APP_CONNEXIONTOAPPWEB)
    throw Error("Connexion from web or mobile missing !");

export const accessValidator = (req: Request, res: Response, next: NextFunction) => {
    let { headers, url }: any = req as any;
    url = String(url).includes("/list") ? String(url).substring(0, String(url).lastIndexOf("/list") + 5) : url;
    url = String(url).includes("?") ? String(url).substring(0, String(url).indexOf("?")) : String(url);

    // NOTE: a previous blanket `url.includes("by/")` bypass used to skip auth
    // entirely for ANY route containing that substring (e.g. /parcelles/byuser/:id,
    // /stocks/byuser/historiques/:id), not just the intended public lookups.
    // Public marketplace "by/" routes are already whitelisted explicitly below,
    // and the "/list/by/:id" location routes already normalize to their
    // whitelisted "/list" entry in exludedRoutes (see the `/list` truncation above).
    if (isMarketplaceRoute({ route: url })) return next()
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
