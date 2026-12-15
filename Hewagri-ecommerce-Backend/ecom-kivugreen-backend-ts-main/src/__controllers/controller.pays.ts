import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Pays } from "../__models/model.pays";
import { NextFunction, Response, Request } from "express";

export const __controllerPays = {
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Pays.findAndCountAll({
                order: [
                    ['id', 'ASC']
                ],
                where: {}
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}