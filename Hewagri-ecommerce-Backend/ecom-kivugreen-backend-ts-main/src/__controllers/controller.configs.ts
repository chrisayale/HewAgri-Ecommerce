import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { Request, Response } from "express";

// Default configuration values
const DEFAULT_CONFIG = {
    taux_change: 2800,      // Default CDF to USD rate
    commission_price: 2.5,  // Default commission percentage
    prix_carte_membre: 5000, // Default carte membre price, CDF
    prix_carte_cooperative: 15000, // Default carte coopérative price, CDF
    penalite_refus_commande: 10000, // Default penalty, CDF
    reversement_api_actif: false,
    whatsapp_contact: "",
    prix_livraison_entrepot: 0,
    prix_livraison_proximite: 0,
    prix_livraison_domicile: 0,
};

export const __controllerConfigs = {
    add: async (req: Request, res: Response) => {
        const { taux_change, commission_price, prix_carte_membre, prix_carte_cooperative, penalite_refus_commande, reversement_api_actif, whatsapp_contact, prix_livraison_entrepot, prix_livraison_proximite, prix_livraison_domicile } = req.body;
        const { currentuser } = req as any
        if (!taux_change || !commission_price) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !taux_change || !commission_price")
        try {
            // Antifraude/traçabilité : les tarifs/devises affectent TOUTE
            // commande future, voir helper.auditlog.ts - on capture l'état
            // avant/après pour pouvoir reconstituer qui a changé quoi.
            const avant = await Configs.findOne({ order: [['id', 'DESC']] })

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
                ...(prix_livraison_entrepot !== undefined ? { prix_livraison_entrepot: parseFloat(prix_livraison_entrepot) } : {}),
                ...(prix_livraison_proximite !== undefined ? { prix_livraison_proximite: parseFloat(prix_livraison_proximite) } : {}),
                ...(prix_livraison_domicile !== undefined ? { prix_livraison_domicile: parseFloat(prix_livraison_domicile) } : {}),
            }, {
                returning: true
            });

            Services.enregistrerAudit({
                entite: 'Configs', id_entite: config?.toJSON ? (config.toJSON() as any)?.id : 1, action: 'modification_tarifs',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: avant?.toJSON ? avant.toJSON() : avant, apres: config?.toJSON ? config.toJSON() : config,
                contexte: 'configurations',
            }).then(() => { }).catch(() => { })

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