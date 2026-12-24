import { completeCodeCountryToPhoneNumber, fillphone } from '../__helpers/helper.fillphone';
import { Services } from './serives.all';
import axios from "axios";
import dotenv from 'dotenv';
import { randomLongNumber } from '../__helpers/helper.random';
import { Paiements } from '../__models/model.payements';
import { log } from 'console';
import { Commandes } from '../__models/model.commandes';
import { STATUT_PAIEMENT } from '../__helpers/helper.paiementwebhook';

dotenv.config();

const { APP_FLEXPAYMERCHANTID, APP_FLEXPAYURL, APP_CALLBACKURL, APP_FLEXPAYTOKEN, APP_FLEXPAYURLCHECK } = process.env;

axios.interceptors.request.use(
    config => {
        // config.headers.apikey = "$2b$10$AS6GbX37SkQS6skhMOYjveDOuUUgvGz9dvsrCbeylWl/SwMkDDp2G";
        // config.headers.apikeyaccess = "kivugreen@api2022";
        return config;
    },
    rejected => {
        return Promise.reject(rejected)
    }
);

axios.interceptors.response.use(
    (resposne) => {
        return resposne;
    }
    , error => {
        const er = error.response ? error.response : undefined;
        // console.log("Catch error Axios ==> Paiement Interface", error);
        return er ? er : Promise.reject(error)
    }
);

const timeout = 120000;

/**
 * En-têtes exigés par FlexPay (même forme que l'intégration qui fonctionne dans
 * le projet de réservation de bus) : JSON + « Authorization: Bearer <jeton> »,
 * sans doubler « Bearer » si le jeton du .env le contient déjà.
 */
export const enTetesFlexPay = () => {
    const jeton = String(APP_FLEXPAYTOKEN || '').trim().replace(/^bearer\s+/i, '');
    return { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${jeton}` };
};

export const Payements = {
    pay: async ({ phone, amount, currency, createdby, reference, customer_phone }: { phone: string, customer_phone: string, amount: number, currency: string, createdby: number, reference: string }): Promise<{ code: number, message: string, data: any }> => {
        return new Promise(async (resolve, reject) => {
            try {
                const _opphone = completeCodeCountryToPhoneNumber({ phone: fillphone({ phone }), withoutplus: true });
                const _copphone = fillphone({ phone: customer_phone });
                const _operationref = reference || randomLongNumber({ length: 13 });
                const _amount = Services.calcAmountBeforePaiement({ amount });

                const payload = {
                    "merchant": APP_FLEXPAYMERCHANTID,
                    "type": "1",
                    "phone": _opphone,
                    "reference": _operationref,
                    "amount": _amount,
                    "currency": currency.trim().toUpperCase(),
                    // Nom exact exigé par l'API FlexPay v2.0 (« callback_url », obligatoire) :
                    // avec « callbackUrl », FlexPay ne connaissait pas notre webhook.
                    "callback_url": APP_CALLBACKURL,
                    // Orthographe acceptée par FlexPay dans l'intégration du projet bus : on envoie les deux.
                    "callbackUrl": APP_CALLBACKURL
                };

                axios({
                    method: 'POST',
                    url: APP_FLEXPAYURL,
                    timeout,
                    headers: enTetesFlexPay(),
                    data: { ...payload }
                })
                    .then((response) => {
                        const { data, status } = response;

                        if (status === 200) {
                            const { code, message, orderNumber } = data;

                            Services.loggerSystem({
                                message: JSON.stringify({ ...data, phone: _opphone, amount, currency, orderNumber }),
                                title: "PAIEMENT AVEC FLEXPAY"
                            });

                            if (code === 0 || code === "0") {
                                Paiements.create({
                                    realref: _operationref,
                                    reference: orderNumber,
                                    customer_phone: _copphone,
                                    phone: _opphone,
                                    amount,
                                    currency,
                                    category: 1,
                                    description: message,
                                    createdby
                                })
                                    .then(resp => {
                                        if (resp instanceof Paiements) {
                                            Services.loggerSystem({
                                                message: JSON.stringify({ ...data, phone: _opphone, amount, currency }),
                                                title: "PAIEMENT AVEC FLEXPAY LOUNCHED"
                                            });
                                            return resolve({ code: 200, message: "A push message was sent the customer", data: { ...data } });
                                        } else {
                                            Services.loggerSystem({
                                                message: JSON.stringify({ ...data, phone: _opphone, amount, currency }),
                                                title: "PAIEMENT AVEC FLEXPAY CRASHED"
                                            });
                                            return reject({ code: 400, message: "An error occured when trying to resolve payement !", data: { error: resp } });
                                        }
                                    })
                                    .catch(err => {
                                        Services.loggerSystem({
                                            message: JSON.stringify({ ...data, phone: _opphone, amount, currency }),
                                            title: "PAIEMENT AVEC FLEXPAY CRASHED"
                                        });
                                        return reject({ code: 400, message: "An error occured when trying to resolve payement !", data: { ...err } });
                                    })
                            } else {
                                Services.onSendSMS({
                                    is_flash: false,
                                    to: fillphone({ phone: _opphone }),
                                    content: `Désolé une erreur vient de se produire lors du paiement veuillez réessayer un peu plus tard !`
                                })
                                    .then(_ => { })
                                    .catch(_ => { })
                                // log(response.data, payload)
                                Services.loggerSystem({
                                    message: JSON.stringify({ ...data, phone: _opphone, amount, currency }),
                                    title: "PAIEMENT AVEC FLEXPAY CRASHED"
                                });
                                return reject({ code, message, data })
                            }

                        } else {
                            Services.loggerSystem({
                                message: JSON.stringify({ ...data, phone: _opphone, amount, currency }),
                                title: "PAIEMENT AVEC FLEXPAY CRASHED"
                            });
                            return reject({ code: 400, message: "an error was occured when trying to process with payement !", data: {} })
                        }
                    })
                    .catch((error) => {
                        Services.loggerSystem({
                            message: JSON.stringify({ ...payload, phone: _opphone, amount, currency }),
                            title: "PAIEMENT AVEC FLEXPAY CRASHED"
                        });
                        console.log("Error on paiement ===> ", error);
                        return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: error.toString() })
                    });
            } catch (error: any) {
                Services.loggerSystem({ title: "Error on paiement ", message: JSON.stringify({ phone, amount, currency }) })
                console.log(" Une erreur vient de se produire on making paiement => ", error);
                return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: error.toString() })
            }
        })
    },
    /**
     * Même appel FlexPay que check(), mais SANS aucun effet de bord propre
     * aux commandes produit (pas de mise à jour Commandes/SMS) - réutilisé
     * par controller.cartesmembres.ts verifierPaiementCarte() pour les
     * paiements de carte membre, qui ont leurs propres effets de bord
     * (date_achat_carte/date_expiration_carte sur Hasmembers).
     */
    checkBrut: async ({ idtransaction }: { idtransaction: string }): Promise<{ code: number, message: string, data: { asstatut: string | number, amount: number, currency: string, phone: string, customer_phone: string, realref: string, paiement: any } }> => {
        const p = await Paiements.findOne({ where: { realref: idtransaction } });
        if (!(p instanceof Paiements)) {
            return { code: 404, message: "Paiement introuvable pour " + idtransaction, data: {} as any };
        }
        const { phone, currency, customer_phone, realref, reference: orderNumber } = p.toJSON() as any;
        const amount = Services.reCalcAmountBeforePaiement({ amount: (p.toJSON() as any).amount });

        // GET /check/{orderNumber} (API FlexPay v2.0) : l'orderNumber renvoyé par
        // FlexPay au lancement (Paiements.reference), pas notre référence marchande.
        const chk = await axios({
            method: 'GET',
            timeout: 30000,
            headers: enTetesFlexPay(),
            url: APP_FLEXPAYURLCHECK + "/" + encodeURIComponent(orderNumber || idtransaction),
        });

        // FlexPay renvoie 404 tant que la transaction n'est pas encore visible
        // de son côté (juste après l'initiation) - ce n'est pas une erreur,
        // juste "en attente" (statut 2), pour éviter de remonter une fausse
        // erreur au client qui vient de lancer le paiement.
        if (chk.status === 404) {
            return { code: 200, message: "ok", data: { asstatut: '2', amount, currency, phone, customer_phone, realref, paiement: p } };
        }
        if (chk.status !== 200) {
            return { code: 500, message: "Erreur lors de la vérification du paiement FlexPay.", data: {} as any };
        }
        const { transaction } = chk.data || {};
        // « Aucune transaction trouvée » (code 1, transaction null) : encore en attente.
        if (!transaction) {
            return { code: 200, message: "ok", data: { asstatut: '2', amount, currency, phone, customer_phone, realref, paiement: p } };
        }
        const { status: asstatut } = transaction as any;
        return {
            code: 200, message: "ok",
            data: { asstatut, amount, currency, phone, customer_phone, realref, paiement: p }
        };
    },
    check: async ({ idtransaction }: { idtransaction: string }): Promise<{ code: number, message: string, data: any }> => {
        return new Promise(async (resolve, reject) => {
            const p = await Paiements.findOne({
                where: {
                    realref: idtransaction, // means where paiement est encore en attente
                },
            });
            if (p instanceof Paiements) {
                const { status: aspstatus, phone, category, createdby, currency, description, customer_phone, createdAt, deletedAt, id, realref, reference, updatedAt } = p.toJSON();
                const amount = Services.reCalcAmountBeforePaiement({ amount: p.toJSON()['amount'] })
                const chk = await axios({
                    method: 'GET',
                    timeout: 0,
                    headers: enTetesFlexPay(),
                    // orderNumber FlexPay (Paiements.reference), voir checkBrut().
                    url: APP_FLEXPAYURLCHECK + "/" + encodeURIComponent(reference || idtransaction),
                })

                const { status, config, data, headers, statusText } = chk
                if (status === 200) {
                    const { code, message, transaction } = data || {};
                    const { status: asstatus } = (transaction || {}) as any;
                    console.log('====================================');
                    console.log("Message from Flexpay =======> ", data);
                    console.log('====================================');
                    // console.log("Message from transacrion is ==> ", message, transaction, "The value of the state is ===> ", status);
                    if (asstatus === '0' || asstatus === 0) {
                        if (1) {
                            const cmds = await Commandes.findAll({ where: { transaction: idtransaction } })
                            for (let index = 0; index < cmds.length; index++) {
                                const cmd = cmds[index];
                                cmd.update({
                                    state: 3
                                })
                                    .then(__ => { })
                                    .catch(err => {
                                        Services.onSendSMS({
                                            is_flash: false,
                                            to: fillphone({ phone: customer_phone || phone }),
                                            content: `Désolé votre paiement de ${amount}${currency} est en cours de traietement ID:${realref}`
                                        })
                                            .then(_ => { })
                                            .catch(_ => { })
                                        return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: data })
                                    })
                            }
                            p.update({ status: STATUT_PAIEMENT.PAYE })
                                .then(__ => { })
                                .catch(__ => { })
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone: customer_phone || phone }),
                                content: `Félicitations votre paiement de ${amount}${currency} a été reçu avec succès ID:${realref}`
                            })
                                .then(_ => { })
                                .catch(_ => { })
                            return resolve({ code: 200, message: "Transaction done resolved !", data: data })
                        } else {
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone: customer_phone || phone }),
                                content: `Désolé votre paiement de ${amount}${currency} est en cours de traietement !`
                            })
                                .then(_ => { })
                                .catch(_ => { })
                            return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: data })
                        }
                    } else {
                        return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: data })
                    }
                } else {
                    return reject({ code: 500, message: "An error occured when trying to resolve payement !", data: data })
                }
            } else {
                reject({
                    code: 404,
                    message: "Not found" + idtransaction,
                    data: idtransaction
                })
            }
        })
    }
}