/**
 * Vérification différée des paiements encore en attente : rattrape les
 * confirmations que le webhook FlexPay n'aurait pas transmises. Un paiement
 * que FlexPay n'a pas tranché RESTE en attente (le client peut encore valider
 * sur son téléphone) ; seul un refus explicite le marque échoué.
 */
import { log } from 'console'
import { Op } from 'sequelize'
import { Paiements } from '../__models/model.payements'
import { STATUT_PAIEMENT } from '../__helpers/helper.paiementwebhook'
import { notifierPublication, trouverPaiementAnnonce, verifierPaiementAnnonce } from './service.annonces'
import { notifierPaiementIntrant, trouverPaiementIntrant, verifierPaiementIntrant } from './service.intrants'
import { confirmerPaiementCommande } from './service.paiementcommande'

const MINUTE = 60_000
const RELANCE_MS = 3 * MINUTE
/** Au-delà, FlexPay ne tranchera plus : on ne l'interroge plus. */
const AGE_MAX_MS = 24 * 60 * MINUTE
/** Tant qu'un paiement a moins d'une heure, une nouvelle vérification est prévue. */
const AGE_SUIVI_MS = 60 * MINUTE

let prochaine: { a: number, minuterie: ReturnType<typeof setTimeout> } | null = null

/** Une seule vérification prévue à la fois : la plus proche l'emporte. */
function planifier(delai: number) {
    const a = Date.now() + delai
    if (prochaine && prochaine.a <= a) return
    if (prochaine) clearTimeout(prochaine.minuterie)
    const minuterie = setTimeout(async () => {
        prochaine = null
        try {
            if (await verifierPaiementsEnAttente()) planifier(RELANCE_MS)
        } catch (error) { log('Vérification des paiements en attente impossible ==> ', error) }
    }, delai)
    minuterie.unref()
    prochaine = { a, minuterie }
}

/** Relit chaque paiement en attente auprès de FlexPay. Renvoie true s'il reste un paiement récent à suivre. */
export async function verifierPaiementsEnAttente(maintenant = Date.now()): Promise<boolean> {
    const paiements = await Paiements.findAll({
        where: { status: STATUT_PAIEMENT.EN_ATTENTE, createdAt: { [Op.gte]: new Date(maintenant - AGE_MAX_MS) } } as any,
    })
    let aSuivre = false
    for (const p of paiements) {
        const { realref, createdAt } = p.toJSON() as any
        let enAttente = true
        try {
            const annonce = await trouverPaiementAnnonce(realref)
            const intrant = annonce ? null : await trouverPaiementIntrant(realref)
            if (annonce) {
                const { etat, nouveau } = await verifierPaiementAnnonce(annonce)
                if (nouveau) notifierPublication(realref)
                enAttente = etat === 'en_attente'
            } else if (intrant) {
                const { etat, nouveau } = await verifierPaiementIntrant(intrant)
                if (nouveau) notifierPaiementIntrant(realref)
                enAttente = etat === 'en_attente'
            } else enAttente = (await confirmerPaiementCommande(realref)) === 'non_confirme'
        } catch (error: any) {
            // Un paiement en erreur n'empêche pas de vérifier les suivants.
            log('Vérification FlexPay impossible ==> ', realref, error?.message || error)
        }
        if (enAttente && maintenant - new Date(createdAt).getTime() < AGE_SUIVI_MS) aSuivre = true
    }
    return aSuivre
}

export const Scheduler = {
    checkPayement: ({ munites, secondes }: { munites: number, secondes: number }) => planifier(munites * MINUTE + secondes * 1000),
}
