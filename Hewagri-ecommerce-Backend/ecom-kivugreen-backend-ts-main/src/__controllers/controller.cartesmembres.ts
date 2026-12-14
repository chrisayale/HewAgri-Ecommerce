import { Request, Response } from "express";
import { Hasmembers } from "../__models/model.hasmembers";
import { Users } from "../__models/model.users";
import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Payements } from "../__services/services.payements";
import { fillphone } from "../__helpers/helper.fillphone";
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
 * Carte membre PVC physique (achat payant, validité 1 an) - voir
 * helper.cartemembre.ts. Isolation : toute action lit/écrit UNIQUEMENT la
 * ligne Hasmembers (TblEcomCooperativeId, TblEcomUserId) de la coopérative
 * ACTIVE de l'appelant - jamais une adhésion d'une autre coopérative du
 * même membre (multi-appartenance).
 */

function resoudreIdCooperativeAppelant(req: Request): number | undefined {
    const { currentuser } = req as any;
    const roles: number[] = currentuser?.roles || [];
    if (roles.includes(1)) return parseInt(req.body.id_cooperative || req.query.id_cooperative as any) || currentuser?.id_cooperative;
    return currentuser?.id_cooperative;
}

export const __controllerCartesMembres = {
    statut: async (req: Request, res: Response) => {
        const { id_membre } = req.params;
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_membre.")
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const adhesion = await Hasmembers.findOne({ where: { TblEcomUserId: parseInt(id_membre), TblEcomCooperativeId: idCooperative } })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Ce membre n'appartient pas à votre coopérative.")
            const { date_achat_carte, date_expiration_carte, statut_paiement_carte } = adhesion.toJSON() as any

            const statut_carte = determinerStatutCarte({ date_achat_carte, date_expiration_carte })
            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const { taux_change, prix_carte_membre } = (config?.toJSON() as any) || { taux_change: 2800, prix_carte_membre: 5000 }

            return Responder(res, HttpStatusCode.Ok, {
                statut_carte,
                peut_commander: peutCommanderCarte({ statut_carte }),
                date_achat_carte,
                date_expiration_carte,
                statut_paiement_carte,
                prix: {
                    CDF: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_membre || 5000, devise: 'CDF', taux_change }),
                    USD: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_membre || 5000, devise: 'USD', taux_change }),
                }
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    commander: async (req: Request, res: Response) => {
        const { id_membre, devise, mode_numero, numero_autre } = req.body;
        if (!id_membre || !devise || !mode_numero) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : id_membre, devise, mode_numero.")
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const adhesion = await Hasmembers.findOne({ where: { TblEcomUserId: parseInt(id_membre), TblEcomCooperativeId: idCooperative } })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Ce membre n'appartient pas à votre coopérative.")
            const { date_achat_carte, date_expiration_carte } = adhesion.toJSON() as any
            const statut_carte = determinerStatutCarte({ date_achat_carte, date_expiration_carte })
            if (!peutCommanderCarte({ statut_carte })) {
                return Responder(res, HttpStatusCode.Conflict, "Ce membre a déjà une carte active, impossible d'en commander une nouvelle.")
            }

            const membre = await Users.findOne({ where: { id: parseInt(id_membre) } })
            if (!membre) return Responder(res, HttpStatusCode.NotFound, "Agriculteur introuvable.")
            const { phone, nom } = membre.toJSON() as any

            const decisionNumero = resoudreNumeroPaiement({ mode: mode_numero, numero_membre: phone, numero_autre })
            if (!decisionNumero.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decisionNumero.motif_rejet)

            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const { taux_change, prix_carte_membre } = (config?.toJSON() as any) || { taux_change: 2800, prix_carte_membre: 5000 }
            const prix = calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_membre || 5000, devise, taux_change })

            const reference = randomLongNumber({ length: 13 })

            const { code, data } = await Payements.pay({
                phone: decisionNumero.numero,
                customer_phone: phone,
                amount: prix.montant,
                currency: prix.devise,
                createdby: parseInt(id_membre),
                reference,
            })
            if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du lancement du paiement FlexPay.")

            await adhesion.update({ statut_paiement_carte: 'en_attente', reference_paiement_carte: reference })

            return Responder(res, HttpStatusCode.Ok, { reference, prix, message: `Un message de paiement a été envoyé au ${decisionNumero.numero}, veuillez valider sur ce téléphone.` })
        } catch (error: any) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error?.toString ? error.toString() : error)
        }
    },

    verifierPaiement: async (req: Request, res: Response) => {
        const { id_membre } = req.params;
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_membre.")
        try {
            const idCooperative = resoudreIdCooperativeAppelant(req);
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const adhesion = await Hasmembers.findOne({ where: { TblEcomUserId: parseInt(id_membre), TblEcomCooperativeId: idCooperative } })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Ce membre n'appartient pas à votre coopérative.")
            const { reference_paiement_carte, statut_paiement_carte } = adhesion.toJSON() as any
            if (statut_paiement_carte === 'payee') {
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte, deja_confirme: true })
            }
            if (!reference_paiement_carte) return Responder(res, HttpStatusCode.NotAcceptable, "Aucune commande de carte en cours pour ce membre.")

            const { code, data } = await Payements.checkBrut({ idtransaction: reference_paiement_carte })
            if (code !== 200) {
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'en_attente' })
            }

            if (data.asstatut === '0' || data.asstatut === 0) {
                const date_achat_carte = new Date()
                const date_expiration_carte = calculerExpirationCarte({ date_achat: date_achat_carte })
                await adhesion.update({ statut_paiement_carte: 'payee', date_achat_carte, date_expiration_carte })
                return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'payee', date_achat_carte, date_expiration_carte })
            }

            return Responder(res, HttpStatusCode.Ok, { statut_paiement_carte: 'en_attente' })
        } catch (error: any) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error?.toString ? error.toString() : error)
        }
    },
}
