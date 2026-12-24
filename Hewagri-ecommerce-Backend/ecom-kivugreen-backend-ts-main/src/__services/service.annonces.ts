/**
 * Publication d'une annonce après paiement. Le paiement est TOUJOURS relu
 * auprès de FlexPay (checkBrut) : le webhook n'est pas signé et l'annonceur
 * connaît sa référence, un faux appel ne doit donc rien publier.
 * Appelé par le webhook FlexPay (controller.payements.ts) et par la page de
 * l'annonceur (controller.annonces.ts) ; un paiement ne compte qu'une fois.
 */
import { connect } from '../__databases/connecte'
import { log } from 'console'
import { Annonces, Annonceurs, PaiementsAnnonces } from '../__models/model.annonces'
import { calculerPeriode } from '../__helpers/helper.annonces'
import { paiementEstConfirme, paiementEstEchoue, STATUT_PAIEMENT } from '../__helpers/helper.paiementwebhook'
import { Payements } from './services.payements'
import { Services } from './serives.all'

export type EtatPaiement = 'paye' | 'en_attente' | 'echoue'

/** Enregistre le paiement confirmé et ouvre ou prolonge la visibilité. Renvoie false s'il était déjà compté. */
export async function appliquerPaiementAnnonce(reference: string, maintenant = new Date()): Promise<boolean> {
    return connect.transaction(async (transaction) => {
        const p = await PaiementsAnnonces.findOne({ where: { reference }, transaction, lock: transaction.LOCK.UPDATE })
        if (!p) return false
        const { id_annonce, mois, statut } = p.toJSON()
        if (statut === 'paye') return false
        const annonce = await Annonces.findOne({ where: { id: id_annonce }, transaction, lock: transaction.LOCK.UPDATE, paranoid: false })
        const a = annonce?.toJSON()
        const { debut, fin } = calculerPeriode(a?.date_expiration, mois, maintenant)
        await p.update({ statut: 'paye', date_paiement: maintenant, debut, fin }, { transaction })
        if (annonce) {
            await annonce.update({
                date_expiration: fin,
                date_publication: a.date_publication || maintenant,
                // Une annonce suspendue par l'administration le reste.
                ...(a.statut === 'suspendue' ? {} : { statut: 'publiee' }),
            }, { transaction })
        }
        return true
    })
}

/** Demande l'état réel du paiement à FlexPay et l'applique. */
export async function verifierPaiementAnnonce(paiement: { reference: string, statut: string }): Promise<{ etat: EtatPaiement, nouveau: boolean }> {
    if (paiement.statut === 'paye') return { etat: 'paye', nouveau: false }
    const { code, data } = await Payements.checkBrut({ idtransaction: paiement.reference })
    if (code !== 200) return { etat: 'en_attente', nouveau: false }
    if (paiementEstConfirme({ statut_transaction: data.asstatut })) {
        const nouveau = await appliquerPaiementAnnonce(paiement.reference)
        if (nouveau) await data.paiement?.update?.({ status: STATUT_PAIEMENT.PAYE }).catch(() => { })
        return { etat: 'paye', nouveau }
    }
    if (paiementEstEchoue({ statut_transaction: data.asstatut })) {
        await data.paiement?.update?.({ status: STATUT_PAIEMENT.ECHOUE }).catch(() => { })
        await PaiementsAnnonces.update({ statut: 'echoue' }, { where: { reference: paiement.reference, statut: 'en_attente' } })
        return { etat: 'echoue', nouveau: false }
    }
    return { etat: 'en_attente', nouveau: false }
}

/** Le paiement reçu par le webhook concerne-t-il une annonce ? */
export async function trouverPaiementAnnonce(reference: string | null | undefined) {
    if (!reference) return null
    const p = await PaiementsAnnonces.findOne({ where: { reference } })
    return p ? (p.toJSON() as any) : null
}

/** SMS à l'annonceur : son annonce est en ligne, jusqu'à quelle date. Ne bloque jamais la publication. */
export async function notifierPublication(reference: string) {
    try {
        const p = await trouverPaiementAnnonce(reference)
        const [a, annonceur] = await Promise.all([
            Annonces.findOne({ where: { id: p?.id_annonce || 0 }, raw: true }) as any,
            Annonceurs.findOne({ where: { id: p?.id_annonceur || 0 }, raw: true }) as any,
        ])
        if (!p || !a || !annonceur) return
        const fin = new Date(p.fin).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
        await Services.onSendSMS({
            is_flash: false, to: annonceur.phone, nature: 'notification',
            content: `Paiement de ${Number(p.prix)} ${p.devise} reçu. Votre annonce « ${String(a.titre).slice(0, 60)} » est visible sur HewAgri jusqu'au ${fin}.`,
        } as any)
    } catch (error) { log(error) }
}
