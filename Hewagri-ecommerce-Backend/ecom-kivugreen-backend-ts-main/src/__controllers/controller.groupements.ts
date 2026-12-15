import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Groupements } from "../__models/model.groupements";
import { NextFunction, Response, Request } from "express";

export const __controllerGroupements = {
    listbychefferie: async (req: Request, res: Response, next: NextFunction) => {
        const { idchefferie } = req.params
        if (!idchefferie) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ! idchefferie")
        try {
            Groupements.findAndCountAll({
                order: [
                    ['groupement', 'ASC']
                ],
                where: {
                    idchefferie: parseInt(idchefferie)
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
            Groupements.findAndCountAll({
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