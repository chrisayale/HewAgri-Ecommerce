import { Request, Response } from "express";
import { Reversements } from "../__models/model.reversements";
import { Commandes } from "../__models/model.commandes";
import { Cooperatives } from "../__models/model.cooperatives";
import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { Payements } from "../__services/services.payements";
import { randomLongNumber } from "../__helpers/helper.random";
import { statusCommandes } from "../__enums/enum.statecommande";
import { validerReversementManuel, peutLancerReversementAutomatique, calculerRecapitulatifFinancier } from "../__helpers/helper.reversement";
import { ControleQualites } from "../__models/model.controlequalite";
import { peutDecaisserCooperative } from "../__helpers/helper.controlequalite";
import { log } from "console";

/**
 * Conditionne le décaissement à l'absence de contrôle qualité/quantité
 * encore bloquant pour cette coopérative - voir
 * controller.controlequalite.ts et helper.controlequalite.ts
 * (statut_paiement='bloque' tant que la pénalité n'est pas actée et/ou que
 * des anomalies signalées restent non résolues).
 */
async function verifierDecaissementAutorise(id_cooperative: number) {
    const nombreControlesBloquants = await ControleQualites.count({ where: { id_cooperative, statut_paiement: 'bloque' } })
    return peutDecaisserCooperative({ nombreControlesBloquants })
}

/**
 * Règlement/reversement KivuGreen-HewAgri -> Coopérative - voir
 * helper.reversement.ts et model.reversements.ts. Distinct du paiement
 * CLIENT -> KivuGreen (controller.payements.ts).
 */

export const __controllerReversements = {
    /**
     * Récapitulatif financier d'une coopérative : total ventes encaissées,
     * commission KivuGreen retenue, net dû, déjà payé et solde restant -
     * PAR devise (CDF/USD). Lecture seule, jamais un calcul destructif.
     */
    recapitulatif: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")

            const [commandesRows, reversementsRows] = await Promise.all([
                Commandes.findAll({ where: { id_cooperative: idcooperative, state: statusCommandes.payed }, attributes: ['prix_total', 'montant_commission_kivugreen', 'montant_net_cooperative', 'currency'] }),
                Reversements.findAll({ where: { id_cooperative: idcooperative }, order: [['id', 'DESC']] }),
            ])

            const recap = calculerRecapitulatifFinancier({
                ventesPayees: commandesRows.map(c => c.toJSON() as any),
                reversements: reversementsRows.map(r => r.toJSON() as any),
            })

            return Responder(res, HttpStatusCode.Ok, {
                recapitulatif: recap,
                historique: reversementsRows.map(r => r.toJSON()),
                reversement_api_actif: (await Configs.findOne({ order: [['id', 'DESC']] }))?.toJSON()?.['reversement_api_actif'] || false,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Règlement MANUEL : montant, opérateur, numéro de transaction (unique)
     * et capture d'écran OBLIGATOIRE (voir middleware.fileupload.ts
     * reversementCapture, expectedFields=['capture_ecran']).
     */
    creerManuel: async (req: Request, res: Response) => {
        const { id_cooperative, montant, currency, operateur, numero_transaction } = req.body as any
        const { currentuser } = req as any
        try {
            const files = req.files as { [fieldname: string]: any } | undefined
            const captureFile = files?.['capture_ecran']
            const decision = validerReversementManuel({
                montant: parseFloat(montant), operateur, numero_transaction,
                capture_ecran_presente: !!captureFile,
            })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative est requis.")
            const decaissement = await verifierDecaissementAutorise(parseInt(id_cooperative))
            if (!decaissement.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decaissement.motif_rejet)
            const dejaExistant = await Reversements.findOne({ where: { numero_transaction } })
            if (dejaExistant) return Responder(res, HttpStatusCode.Conflict, "Ce numéro de transaction a déjà été enregistré.")

            const { code, data } = await Services.uploadfile({ inputs: { file: req, type: 'capture_ecran', saveas: 'as_reversements' } })
            if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi de la capture d'écran.")

            const reversement = await Reversements.create({
                id_cooperative: parseInt(id_cooperative),
                montant: parseFloat(montant),
                currency: (currency || 'CDF').toUpperCase(),
                mode: 'manuel',
                operateur,
                numero_transaction,
                capture_ecran_url: data.fullpath,
                statut: 'reussi',
                createdby: currentuser?.__id,
            })

            Services.enregistrerAudit({
                entite: 'Reversement', id_entite: (reversement.toJSON() as any)?.id, action: 'creation_manuelle',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: null, apres: reversement.toJSON(), contexte: 'reversements',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, reversement)
        } catch (error: any) {
            log(error)
            // Contrainte unique numero_transaction prise en défaut par une
            // course concurrente (vérifiée ci-dessus, mais jamais garantie
            // à 100% sans verrou DB) - message clair plutôt qu'une erreur SQL brute.
            if (error?.name === 'SequelizeUniqueConstraintError') {
                return Responder(res, HttpStatusCode.Conflict, "Ce numéro de transaction a déjà été enregistré.")
            }
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Règlement AUTOMATIQUE (API) : réutilise le même rail FlexPay que la
     * collecte client (Services.payements), ici en l'envoyant vers le
     * numéro Mobile Money business enregistré de la coopérative
     * (Cooperatives.mobile_money[0]) - gardé par Configs.reversement_api_actif.
     */
    lancerAutomatique: async (req: Request, res: Response) => {
        const { id_cooperative, montant, currency } = req.body as any
        const { currentuser } = req as any
        try {
            const configRow = await Configs.findOne({ order: [['id', 'DESC']] })
            const apiActive = !!(configRow?.toJSON() as any)?.reversement_api_actif
            const decision = peutLancerReversementAutomatique({ montant: parseFloat(montant), apiActive })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            const decaissement = await verifierDecaissementAutorise(parseInt(id_cooperative))
            if (!decaissement.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decaissement.motif_rejet)

            const coop = await Cooperatives.findOne({ where: { id: id_cooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const { mobile_money, phone } = coop.toJSON() as any
            const numeroDestinataire = Array.isArray(mobile_money) && mobile_money[0]?.numero ? mobile_money[0].numero : phone
            if (!numeroDestinataire) return Responder(res, HttpStatusCode.NotAcceptable, "Aucun numéro Mobile Money business enregistré pour cette coopérative.")

            const numero_transaction = randomLongNumber({ length: 13 })
            const reversement = await Reversements.create({
                id_cooperative: parseInt(id_cooperative),
                montant: parseFloat(montant),
                currency: (currency || 'CDF').toUpperCase(),
                mode: 'automatique_api',
                operateur: 'M-Pesa',
                numero_transaction,
                statut: 'en_attente',
                createdby: currentuser?.__id,
            })

            Services.enregistrerAudit({
                entite: 'Reversement', id_entite: (reversement.toJSON() as any)?.id, action: 'creation_automatique',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: null, apres: reversement.toJSON(), contexte: 'reversements',
            }).then(() => { }).catch(() => { })

            try {
                const { code } = await Payements.pay({
                    phone: numeroDestinataire,
                    customer_phone: numeroDestinataire,
                    amount: parseFloat(montant),
                    currency: (currency || 'CDF').toUpperCase(),
                    createdby: currentuser?.__id,
                    reference: numero_transaction,
                })
                if (code === 200) {
                    return Responder(res, HttpStatusCode.Ok, reversement)
                }
                await reversement.update({ statut: 'echoue', motif_echec: "Réponse inattendue du rail de paiement." })
                return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du lancement du paiement automatique.")
            } catch (err: any) {
                await reversement.update({ statut: 'echoue', motif_echec: err?.message || "Erreur lors de l'appel API." })
                return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du lancement du paiement automatique.")
            }
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
