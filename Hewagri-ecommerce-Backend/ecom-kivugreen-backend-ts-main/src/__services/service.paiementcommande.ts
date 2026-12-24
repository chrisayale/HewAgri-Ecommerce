/**
 * État réel du paiement d'une commande, relu auprès de FlexPay. Appelé par le
 * webhook et par la vérification différée (services.scheduler.ts).
 * Le webhook est public et non signé : il ne fait que signaler. Le paiement
 * n'est validé que si FlexPay, interrogé par notre serveur, le confirme.
 */
import { log } from 'console'
import { Op } from 'sequelize'
import { Commandes } from '../__models/model.commandes'
import { Paiements } from '../__models/model.payements'
import { fillphone } from '../__helpers/helper.fillphone'
import { doitTraiterPaiementConfirme, paiementEstConfirme, paiementEstEchoue, STATUT_PAIEMENT } from '../__helpers/helper.paiementwebhook'
import { Payements } from './services.payements'
import { Services } from './serives.all'

export type ResultatConfirmation = 'traite' | 'deja_traite' | 'echoue' | 'non_confirme'

/** FlexPay peut signaler un paiement un peu avant de le montrer dans /check : on réessaie. */
export const DELAIS_NOUVEL_ESSAI_MS = [10_000, 30_000, 60_000]
const enCours = new Set<string>()

/** Interroge FlexPay : payé, refusé, ou toujours en attente (rien n'est alors modifié). */
export async function confirmerPaiementCommande(realref: string, providerReference?: string): Promise<ResultatConfirmation> {
    const { code, data } = await Payements.checkBrut({ idtransaction: realref })
    if (code !== 200) return 'non_confirme'
    const refuse = paiementEstEchoue({ statut_transaction: data?.asstatut })
    if (!refuse && !paiementEstConfirme({ statut_transaction: data?.asstatut })) return 'non_confirme'

    // Relu après l'appel réseau : un autre signalement a pu aboutir entre-temps.
    const p = await Paiements.findOne({ where: { realref } })
    if (!(p instanceof Paiements)) return 'non_confirme'
    if (refuse) return marquerEchec(realref, p.toJSON())
    const { status, phone, customer_phone, amount, currency } = p.toJSON() as any
    if (!doitTraiterPaiementConfirme({ status_actuel: status })) return 'deja_traite'

    const commandes = await Commandes.findAll({ where: { transaction: realref } })
    for (const commande of commandes) {
        // Déjà en livraison (2) ou livrée (4) : on ne revient pas en arrière.
        if (![2, 4].includes(Number((commande.toJSON() as any).state))) await commande.update({ state: 3 })
    }
    // Un seul appel l'emporte, même si le webhook et la vérification différée se croisent : un seul SMS.
    const [gagne] = await Paiements.update(
        { status: STATUT_PAIEMENT.PAYE, ...(providerReference ? { provider_reference: providerReference } : {}) } as any,
        { where: { realref, status: { [Op.ne]: STATUT_PAIEMENT.PAYE } } as any })
    if (!gagne) return 'deja_traite'

    Services.onSendSMS({
        is_flash: false,
        to: fillphone({ phone: customer_phone || phone }),
        content: `Félicitations votre paiement de ${amount}${currency} a été reçu avec succès ID:${realref}`
    }).then(() => { }).catch(() => { })
    // Transporteurs choisis au panier : trajet, prix convenu, délai, lieu de remise.
    Services.notifierTransporteursCommande({ transaction: realref }).then(() => { }).catch(() => { })
    return 'traite'
}

/** Refus confirmé par FlexPay : noté une seule fois, la commande reste impayée. */
async function marquerEchec(realref: string, { phone, customer_phone, amount, currency }: any): Promise<ResultatConfirmation> {
    const [note] = await Paiements.update({ status: STATUT_PAIEMENT.ECHOUE } as any, { where: { realref, status: STATUT_PAIEMENT.EN_ATTENTE } as any })
    if (note) {
        Services.onSendSMS({
            is_flash: false,
            to: fillphone({ phone: customer_phone || phone }),
            content: `Votre paiement de ${amount}${currency} n'a pas abouti ID:${realref}. Vous pouvez réessayer.`
        }).then(() => { }).catch(() => { })
    }
    return 'echoue'
}

/**
 * Traite un signalement du webhook : premier essai immédiat, puis nouveaux
 * essais en arrière-plan. Un seul suivi à la fois par paiement, pour qu'une
 * rafale de faux appels n'interroge pas FlexPay en boucle.
 */
export async function traiterSignalementPaiement(realref: string, providerReference?: string): Promise<ResultatConfirmation> {
    if (enCours.has(realref)) return 'non_confirme'
    enCours.add(realref)
    const essayer = () => confirmerPaiementCommande(realref, providerReference).catch((e: any): ResultatConfirmation => {
        log('Vérification FlexPay impossible ==> ', realref, e?.message || e)
        return 'non_confirme'
    })
    const suivre = (essai: number) => {
        if (essai >= DELAIS_NOUVEL_ESSAI_MS.length) { enCours.delete(realref); return }
        setTimeout(async () => {
            if (await essayer() === 'non_confirme') suivre(essai + 1)
            else enCours.delete(realref)
        }, DELAIS_NOUVEL_ESSAI_MS[essai]).unref()
    }
    const resultat = await essayer()
    if (resultat === 'non_confirme') suivre(0)
    else enCours.delete(realref)
    return resultat
}
