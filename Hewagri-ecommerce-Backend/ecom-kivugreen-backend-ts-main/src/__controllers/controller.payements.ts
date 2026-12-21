import { Commande, Commandes } from './../__models/model.commandes';
import { Paiements } from "../__models/model.payements";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Payements } from "../__services/services.payements";
import { log } from "console";
import { NextFunction, Request, Response } from "express";
import { Users } from "../__models/model.users";
import { Produits } from "__models/model.produits";
import { Hasproducts } from "../__models/model.hasproducts";
import { randomLongNumber } from '../__helpers/helper.random';
import { fillphone } from '../__helpers/helper.fillphone';
import { Services } from '../__services/serives.all';
import { doitTraiterPaiementConfirme, paiementEstConfirme } from '../__helpers/helper.paiementwebhook';

export const __controllerPayements = {
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Paiements.belongsTo(Users, { foreignKey: "createdby" })
            // Paiements.hasMany(Hasproducts, { foreignKey: "realref" })
            Paiements.findAll({
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
                    }
                ],
                where: {}
            })
                .then(async list => {
                    const treated: any[] = []
                    for (let index = 0; index < list.length; index++) {
                        const { realref, reference } = list[index].toJSON() as any;
                        const prds: Commande[] = await Commandes.findAll({
                            raw: true,
                            where: {
                                transaction: realref
                            }
                        })
                        treated.push({
                            ...list[index].toJSON(),
                            __tbl_ecom_commandes: prds
                        })
                    }
                    return Responder(res, HttpStatusCode.Ok, treated)
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbystatus: async (req: Request, res: Response, next: NextFunction) => {
        const { status } = req.params;
        if (!status) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least status !")
        try {
            Paiements.hasOne(Users, { foreignKey: "createdby" })
            Paiements.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    status
                }
            })
                .then(list => {
                    return Responder(res, HttpStatusCode.Ok, list)
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyowner: async (req: Request, res: Response, next: NextFunction) => {

    },
    makepayement: async (req: Request, res: Response, next: NextFunction) => {
        const { phone, amount, currency } = req.body;
        if (!phone || !amount || !currency)
            return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !phone || !amount || !currency")
        try {
            Payements.pay({
                amount,
                currency,
                phone,
                createdby: 0,
                reference: randomLongNumber({ length: 13 }),
                customer_phone: phone
            })
                .then(pay => {
                    const { code, data, message } = pay
                    log("Reesponse from payement ===> ", data)
                    return Responder(res, HttpStatusCode.Ok, data)
                })
                .catch((err: any) => {
                    log("Error on payement ==> ", err.toString())
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Callback/webhook PUSH FlexPay (APP_CALLBACKURL, voir
     * services.payements.ts Payements.pay()) - complète la vérification par
     * polling existante (check()) sans la remplacer. IDEMPOTENT : un
     * paiement déjà confirmé (status=2) n'est jamais retraité, même si
     * FlexPay renvoie le même callback plusieurs fois (retries réseau).
     * Toujours répondre 200 à FlexPay (même référence inconnue/déjà
     * traitée) pour éviter des retries infinis de leur côté.
     */
    webhookFlexPay: async (req: Request, res: Response) => {
        const body = req.body as any
        // Callback FlexPay (serveur-à-serveur, seule source de vérité du
        // statut réel) : {code, reference, orderNumber, provider_reference,
        // message}. `orderNumber` est ce que Paiements.reference stocke
        // (voir services.payements.ts pay() : reference=orderNumber,
        // realref=notre référence marchande) - donc la recherche DOIT se
        // faire sur orderNumber en priorité, jamais sur `reference` qui est
        // notre propre référence échoée par FlexPay et ne correspond à
        // aucune colonne `reference` ici. `code` (pas `status`) porte le
        // résultat : "0" = succès, tout le reste = échec/à ignorer.
        const orderNumber = body?.orderNumber || body?.reference
        const codeTransaction = body?.code ?? body?.status ?? body?.transaction?.status
        const providerReference = body?.provider_reference || body?.providerReference
        if (!orderNumber) return Responder(res, HttpStatusCode.Ok, "reference manquante, ignoré.")
        try {
            // orderNumber d'abord ; sinon notre référence marchande (« reference » du callback).
            const p = (await Paiements.findOne({ where: { reference: orderNumber } }))
                || (body?.reference ? await Paiements.findOne({ where: { realref: body.reference } }) : null)
            if (!(p instanceof Paiements)) return Responder(res, HttpStatusCode.Ok, "paiement inconnu, ignoré.")
            const { status: statutActuel, realref, phone, customer_phone, amount, currency } = p.toJSON() as any

            if (!doitTraiterPaiementConfirme({ status_actuel: statutActuel })) {
                return Responder(res, HttpStatusCode.Ok, "déjà traité.")
            }
            if (!paiementEstConfirme({ statut_transaction: codeTransaction })) {
                return Responder(res, HttpStatusCode.Ok, "paiement non confirmé par FlexPay.")
            }

            const cmds = await Commandes.findAll({ where: { transaction: realref } })
            for (const cmd of cmds) {
                await cmd.update({ state: 3 }).catch(() => { })
            }
            await p.update({ status: 2, ...(providerReference ? { provider_reference: providerReference } : {}) })

            Services.onSendSMS({
                is_flash: false,
                to: fillphone({ phone: customer_phone || phone }),
                content: `Félicitations votre paiement de ${amount}${currency} a été reçu avec succès ID:${realref}`
            }).then(() => { }).catch(() => { })
            // Transporteurs choisis au panier : trajet, prix convenu, délai, lieu de remise.
            Services.notifierTransporteursCommande({ transaction: realref }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, "traité.")
        } catch (error) {
            log(error)
            // Toujours 200 : une erreur de notre côté ne doit pas déclencher
            // un déluge de retries FlexPay sur un webhook déjà reçu.
            return Responder(res, HttpStatusCode.Ok, "erreur interne, voir logs.")
        }
    }
}