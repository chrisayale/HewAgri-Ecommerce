/**
 * Commandes de semences et de produits phytosanitaires : effet d'un paiement.
 * Comme pour les annonces, le paiement est TOUJOURS relu auprès de FlexPay :
 * le webhook n'est pas signé. Appelé par le webhook, la vérification différée
 * (services.scheduler.ts) et la page de suivi.
 */
import { log } from 'console'
import { literal, Transaction } from 'sequelize'
import { connect } from '../__databases/connecte'
import { CommandesIntrants, LignesIntrants, OffresIntrants, PaiementsIntrants, Semenciers } from '../__models/model.intrants'
import { paiementEstConfirme, paiementEstEchoue, STATUT_PAIEMENT } from '../__helpers/helper.paiementwebhook'
import { Payements } from './services.payements'
import { Services } from './serives.all'

export type EtatPaiement = 'paye' | 'en_attente' | 'echoue'

export async function envoyerSms(to: string, content: string) {
    try { await Services.onSendSMS({ is_flash: false, to, content, nature: 'notification' } as any) } catch (error) { log(error) }
}

export async function trouverPaiementIntrant(reference: string | null | undefined): Promise<any> {
    return reference ? PaiementsIntrants.findOne({ where: { reference }, raw: true }) : null
}

/** Retire (-1) ou rend (+1) au stock les quantités d'une commande ; jamais sous zéro. Renvoie false si un lot manquait. */
export async function mouvementStock(id_commande: number, sens: 1 | -1, transaction: Transaction): Promise<boolean> {
    let suffisant = true
    const lignes: any[] = await LignesIntrants.findAll({ where: { id_commande }, order: [['id_offre', 'ASC']], raw: true, transaction })
    for (const l of lignes) {
        const offre = await OffresIntrants.findOne({ where: { id: l.id_offre }, transaction, lock: transaction.LOCK.UPDATE, paranoid: false })
        if (!offre) continue
        if (sens < 0 && offre.toJSON().stock < l.qte) suffisant = false
        await offre.update({ stock: literal(sens > 0 ? `stock + ${Number(l.qte)}` : `GREATEST(stock - ${Number(l.qte)}, 0)`) }, { transaction })
    }
    return suffisant
}

/** Enregistre un paiement confirmé et sort le stock. Renvoie false s'il était déjà compté. */
export async function appliquerPaiementIntrant(reference: string, maintenant = new Date()): Promise<boolean> {
    return connect.transaction(async (transaction) => {
        const p = await PaiementsIntrants.findOne({ where: { reference }, transaction, lock: transaction.LOCK.UPDATE })
        if (!p || p.toJSON().statut === 'paye') return false
        await p.update({ statut: 'paye', date_paiement: maintenant }, { transaction })
        const commande = await CommandesIntrants.findOne({ where: { id: p.toJSON().id_commande }, transaction, lock: transaction.LOCK.UPDATE })
        // Commande déjà payée par un autre numéro, ou annulée : l'administration voit la somme à rembourser.
        if (!commande || commande.toJSON().statut !== 'a_payer') return false
        const suffisant = await mouvementStock(commande.toJSON().id, -1, transaction)
        await commande.update({ statut: 'payee', date_paiement: maintenant, stock_insuffisant: !suffisant }, { transaction })
        return true
    })
}

export async function verifierPaiementIntrant(paiement: { reference: string, statut: string }): Promise<{ etat: EtatPaiement, nouveau: boolean }> {
    if (paiement.statut === 'paye') return { etat: 'paye', nouveau: false }
    const { code, data } = await Payements.checkBrut({ idtransaction: paiement.reference })
    if (code !== 200) return { etat: 'en_attente', nouveau: false }
    if (paiementEstConfirme({ statut_transaction: data.asstatut })) {
        const nouveau = await appliquerPaiementIntrant(paiement.reference)
        await data.paiement?.update?.({ status: STATUT_PAIEMENT.PAYE }).catch(() => { })
        return { etat: 'paye', nouveau }
    }
    if (paiementEstEchoue({ statut_transaction: data.asstatut })) {
        await data.paiement?.update?.({ status: STATUT_PAIEMENT.ECHOUE }).catch(() => { })
        await PaiementsIntrants.update({ statut: 'echoue' }, { where: { reference: paiement.reference, statut: 'en_attente' } })
        return { etat: 'echoue', nouveau: false }
    }
    return { etat: 'en_attente', nouveau: false }
}

/** SMS à l'acheteur et au semencier ; un SMS perdu ne change rien à la commande. */
export async function notifierPaiementIntrant(reference: string) {
    try {
        const p = await trouverPaiementIntrant(reference)
        const c: any = await CommandesIntrants.findOne({ where: { id: p?.id_commande || 0 }, raw: true })
        const s: any = c && await Semenciers.findOne({ where: { id: c.id_semencier }, raw: true })
        if (!s) return
        await envoyerSms(c.acheteur_phone, `Paiement de ${Number(c.total)} ${c.devise} reçu pour la commande ${c.reference}. ${s.nom} (${s.phone}) prépare vos produits. Suivi : kivugreen.cd/semences/commande/${c.reference}`)
        await envoyerSms(s.phone, `Nouvelle commande payée ${c.reference} : ${Number(c.total)} ${c.devise}, client ${c.acheteur_nom} (${c.acheteur_phone}). Détails sur kivugreen.cd/espace-semencier`)
    } catch (error) { log(error) }
}
