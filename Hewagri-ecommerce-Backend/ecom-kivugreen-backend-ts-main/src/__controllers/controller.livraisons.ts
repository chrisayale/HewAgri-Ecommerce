import { Request, Response } from "express";
import { Livraisons } from "../__models/model.livraisons";
import { Commandes } from "../__models/model.commandes";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { peutConfirmerRemise, peutConfirmerOuverture } from "../__helpers/helper.livraison";
import { log } from "console";

/**
 * Livraison finale au client (entrepôt/proximité/domicile) - voir
 * helper.livraison.ts et model.livraisons.ts. La création se fait dans
 * Services.placecommande (serives.all.ts), pas ici.
 */

export const __controllerLivraisons = {
    /** Bon de livraison : détail commande + statut remise/ouverture. */
    getByTransaction: async (req: Request, res: Response) => {
        const { transaction } = req.params as any
        try {
            const livraison = await Livraisons.findOne({ where: { transaction } })
            if (!(livraison instanceof Livraisons)) return Responder(res, HttpStatusCode.NotFound, "Aucune livraison trouvée pour cette commande.")
            const lignes = await Commandes.findAll({ where: { transaction } })
            return Responder(res, HttpStatusCode.Ok, { ...(livraison.toJSON() as any), lignes: lignes.map(l => l.toJSON()) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Scan QR/code par le livreur à la remise du colis. */
    confirmerRemise: async (req: Request, res: Response) => {
        const { transaction } = req.params as any
        const { code_remise } = req.body as any
        const { currentuser } = req as any
        try {
            const livraison = await Livraisons.findOne({ where: { transaction } })
            if (!(livraison instanceof Livraisons)) return Responder(res, HttpStatusCode.NotFound, "Livraison introuvable.")
            const avant = livraison.toJSON() as any
            const decision = peutConfirmerRemise({ statut: avant.statut, code_saisi: code_remise, code_attendu: avant.code_remise })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            await livraison.update({ statut: 'remise', date_remise: new Date() })

            Services.enregistrerAudit({
                entite: 'Livraison', id_entite: avant.id, action: 'remise',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant, apres: livraison.toJSON(), contexte: 'livraisons',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, livraison)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Confirmation d'ouverture/réception par l'acheteur (signale une anomalie éventuelle). */
    confirmerOuverture: async (req: Request, res: Response) => {
        const { transaction } = req.params as any
        const { code_remise, anomalie } = req.body as any
        try {
            const livraison = await Livraisons.findOne({ where: { transaction } })
            if (!(livraison instanceof Livraisons)) return Responder(res, HttpStatusCode.NotFound, "Livraison introuvable.")
            const avant = livraison.toJSON() as any
            const decision = peutConfirmerOuverture({ statut: avant.statut, code_saisi: code_remise, code_attendu: avant.code_remise })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            await livraison.update({ statut: 'ouverture_confirmee', date_ouverture: new Date(), anomalie_ouverture: anomalie || null })

            Services.enregistrerAudit({
                entite: 'Livraison', id_entite: avant.id, action: 'ouverture',
                avant, apres: livraison.toJSON(), justification: anomalie || null, contexte: 'livraisons',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, livraison)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
