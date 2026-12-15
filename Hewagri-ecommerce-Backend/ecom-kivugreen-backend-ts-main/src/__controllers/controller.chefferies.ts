import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Chefferies } from "../__models/model.chefferies";
import { NextFunction, Response, Request } from "express";

export const __controllerChefferies = {
    listbyterritoire: async (req: Request, res: Response, next: NextFunction) => {
        const { idterritoire } = req.params
        if (!idterritoire) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ! idterritoire")
        try {
            Chefferies.findAndCountAll({
                order: [
                    ['chefferie_secteur', 'ASC']
                ],
                where: {
                    idterritoire: parseInt(idterritoire)
                }
            })
                .then(({ count, rows }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Chefferies.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {}
            })
                .then(({ count, rows }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}