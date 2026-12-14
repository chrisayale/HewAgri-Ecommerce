import { Request, Response } from "express";
import { Cooperatives } from "../__models/model.cooperatives";
import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Payements } from "../__services/services.payements";
import { randomLongNumber } from "../__helpers/helper.random";
import { log } from "console";
import {
    calculerExpirationCarte,
    calculerPrixCarteDevise,
    determinerStatutCarte,
    peutCommanderCarte,
    resoudreNumeroPaiement,
} from "../__helpers/helper.cartemembre";

/**
 * Carte coopérative PVC physique (achat payant, validité 1 an) - même
 * fonctions pures que la carte membre (helper.cartemembre.ts, génériques,
 * réutilisées telles quelles). Distincte de la carte membre : ici c'est la
 * coopérative elle-même (pas un membre précis) qui est titulaire de la
 * carte ; son QR réutilise Cooperatives.num_enregistrement (déjà unique,
 * généré à la création - voir controller.cooperatives.ts add()/demande()).
 */

function resoudreIdCooperativeAppelant(req: Request): number | undefined {
    const { currentuser } = req as any;
    const roles: number[] = currentuser?.roles || [];
    if (roles.includes(1)) return parseInt(req.body.id_cooperative || req.query.id_cooperative as any) || currentuser?.id_cooperative;
    return currentuser?.id_cooperative;
}

export const __controllerCarteCooperative = {
    statut: async (req: Request, res: Response) => {
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const coop = await Cooperatives.findOne({ where: { id: idCooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const { date_achat_carte, date_expiration_carte, statut_paiement_carte, num_enregistrement } = coop.toJSON() as any

            const statut_carte = determinerStatutCarte({ date_achat_carte, date_expiration_carte })
            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const { taux_change, prix_carte_cooperative } = (config?.toJSON() as any) || { taux_change: 2800, prix_carte_cooperative: 15000 }

            return Responder(res, HttpStatusCode.Ok, {
                carte_qr: num_enregistrement,
                statut_carte,
                peut_commander: peutCommanderCarte({ statut_carte }),
                date_achat_carte,
                date_expiration_carte,
                statut_paiement_carte,
                prix: {
                    CDF: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_cooperative || 15000, devise: 'CDF', taux_change }),
                    USD: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_cooperative || 15000, devise: 'USD', taux_change }),
                }
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    commander: async (req: Request, res: Response) => {
        const { devise, mode_numero, numero_autre } = req.body;
        if (!devise || !mode_numero) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : devise, mode_numero.")
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const coop = await Cooperatives.findOne({ where: { id: idCooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const { date_achat_carte, date_expiration_carte, phone } = coop.toJSON() as any
            const statut_carte = determinerStatutCarte({ date_achat_carte, date_expiration_carte })
            if (!peutCommanderCarte({ statut_carte })) {
                return Responder(res, HttpStatusCode.Conflict, "Cette coopérative a déjà une carte active, impossible d'en commander une nouvelle.")
            }

            const decisionNumero = resoudreNumeroPaiement({ mode: mode_numero, numero_membre: phone, numero_autre })
            if (!decisionNumero.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decisionNumero.motif_rejet)

            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const { taux_change, prix_carte_cooperative } = (config?.toJSON() as any) || { taux_change: 2800, prix_carte_cooperative: 15000 }
            const prix = calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_cooperative || 15000, devise, taux_change })

            const reference = randomLongNumber({ length: 13 })

            const { code } = await Payements.pay({
                phone: decisionNumero.numero,
                customer_phone: phone,
                amount: prix.montant,
                currency: prix.devise,
                createdby: idCooperative,
                reference,
            })
            if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du lancement du paiement FlexPay.")

            await coop.update({ statut_paiement_carte: 'en_attente', reference_paiement_carte: reference })

            return Responder(res, HttpStatusCode.Ok, { reference, prix, message: `Un message de paiement a été envoyé au ${decisionNumero.numero}, veuillez valider sur ce téléphone.` })
        } catch (error: any) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error?.toString ? error.toString() : error)
        }
    },

    verifierPaiement: async (req: Request, res: Response) => {
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const coop = await Cooperatives.findOne({ where: { id: idCooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const { reference_paiement_carte, statut_paiement_carte } = coop.toJSON() as any
            if (statut_paiement_carte === 'payee') {
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte, deja_confirme: true })
            }
            if (!reference_paiement_carte) return Responder(res, HttpStatusCode.NotAcceptable, "Aucune commande de carte en cours pour cette coopérative.")

            const { code, data } = await Payements.checkBrut({ idtransaction: reference_paiement_carte })
            if (code !== 200) {
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'en_attente' })
            }

            if (data.asstatut === '0' || data.asstatut === 0) {
                const date_achat_carte = new Date()
                const date_expiration_carte = calculerExpirationCarte({ date_achat: date_achat_carte })
                await coop.update({ statut_paiement_carte: 'payee', date_achat_carte, date_expiration_carte })
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'payee', date_achat_carte, date_expiration_carte })
            }

            return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'en_attente' })
        } catch (error: any) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error?.toString ? error.toString() : error)
        }
    },
}
