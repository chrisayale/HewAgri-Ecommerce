import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Request, Response } from "express";

// Default configuration values
const DEFAULT_CONFIG = {
    taux_change: 2800,      // Default CDF to USD rate
    commission_price: 2.5   // Default commission percentage
};

export const __controllerConfigs = {
    add: async (req: Request, res: Response) => {
        const { taux_change, commission_price } = req.body;
        if (!taux_change || !commission_price) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !taux_change || !commission_price")
        try {
            // Use upsert to create or update the config record
            const [config] = await Configs.upsert({
                id: 1,
                taux_change: parseFloat(taux_change),
                commission_price: parseFloat(commission_price)
            }, {
                returning: true
            });
            return Responder(res, HttpStatusCode.Ok, config)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    get: async (req: Request, res: Response) => {
        try {
            const config = await Configs.findOne({
                limit: 1,
                order: [['id', 'desc']]
            });

            if (config) {
                return Responder(res, HttpStatusCode.Ok, config);
            } else {
                // Return default configuration if none exists
                return Responder(res, HttpStatusCode.Ok, DEFAULT_CONFIG);
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}