import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Request, Response } from "express";

// Default configuration values
const DEFAULT_CONFIG = {
    taux_change: 2800,      // Default CDF to USD rate
    commission_price: 2.5,  // Default commission percentage
    prix_carte_membre: 5000, // Default carte membre price, CDF
    prix_carte_cooperative: 15000, // Default carte coopérative price, CDF
    penalite_refus_commande: 10000, // Default penalty, CDF
    reversement_api_actif: false,
    whatsapp_contact: ""
};

export const __controllerConfigs = {
    add: async (req: Request, res: Response) => {
        const { taux_change, commission_price, prix_carte_membre, prix_carte_cooperative, penalite_refus_commande, reversement_api_actif, whatsapp_contact } = req.body;
        if (!taux_change || !commission_price) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !taux_change || !commission_price")
        try {
            // Use upsert to create or update the config record. prix_carte_membre /
            // prix_carte_cooperative / penalite_refus_commande / reversement_api_actif
            // sont optionnels ici pour ne pas casser les anciens appels qui
            // n'envoient que taux_change/commission_price - ils gardent alors
            // leur valeur précédente (upsert ne touche pas une colonne omise).
            const [config] = await Configs.upsert({
                id: 1,
                taux_change: parseFloat(taux_change),
                commission_price: parseFloat(commission_price),
                ...(prix_carte_membre !== undefined ? { prix_carte_membre: parseFloat(prix_carte_membre) } : {}),
                ...(prix_carte_cooperative !== undefined ? { prix_carte_cooperative: parseFloat(prix_carte_cooperative) } : {}),
                ...(penalite_refus_commande !== undefined ? { penalite_refus_commande: parseFloat(penalite_refus_commande) } : {}),
                ...(reversement_api_actif !== undefined ? { reversement_api_actif: reversement_api_actif === true || reversement_api_actif === 'true' } : {}),
                ...(whatsapp_contact !== undefined ? { whatsapp_contact } : {}),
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