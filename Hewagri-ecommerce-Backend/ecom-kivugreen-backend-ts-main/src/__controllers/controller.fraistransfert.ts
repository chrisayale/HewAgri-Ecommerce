import { Request, Response } from "express";
import { FraisTransferts } from "../__models/model.fraistransferts";
import { Hasproducts } from "../__models/model.hasproducts";
import { Produits } from "../__models/model.produits";
import { Cooperatives } from "../__models/model.cooperatives";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { validerFraisTransfert } from "../__helpers/helper.fraistransfert";
import { log } from "console";

/**
 * Frais de transfert coopérative -> entrepôt KivuGreen, PAR produit (selon
 * son unité de mesure principale) - voir helper.fraistransfert.ts et
 * model.fraistransferts.ts. Configuration réservée au super_admin.
 */

export const __controllerFraisTransfert = {
    /**
     * Liste tous les produits déjà proposés par cette coopérative (déduits
     * de Hasproducts), avec le frais de transfert configuré (ou `null` +
     * alerte "non configuré").
     */
    lister: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")

            Hasproducts.belongsTo(Produits)
            const lignes = await Hasproducts.findAll({
                where: { TblEcomCooperativeId: idcooperative },
                include: [{ model: Produits, required: true, attributes: ['id', 'produit', 'unite_mesure'] }],
            })

            // Produits distincts proposés par cette coopérative (une même
            // livraison peut générer plusieurs lignes Hasproducts).
            const produitsParId = new Map<number, any>()
            for (const l of lignes) {
                const { TblEcomProduitId, __tbl_ecom_produit } = l.toJSON() as any
                if (!produitsParId.has(TblEcomProduitId)) produitsParId.set(TblEcomProduitId, __tbl_ecom_produit)
            }

            const frais = await FraisTransferts.findAll({ where: { id_cooperative: idcooperative } })
            const fraisParProduit = new Map<number, any>()
            for (const f of frais) {
                const data = f.toJSON() as any
                fraisParProduit.set(data.id_produit, data)
            }

            const produits = Array.from(produitsParId.entries()).map(([id_produit, produit]) => {
                const ligne = fraisParProduit.get(id_produit)
                return {
                    id_produit, produit: produit?.produit, unite_mesure: produit?.unite_mesure,
                    montant_cdf: ligne?.montant_cdf ?? null,
                    configure: !!ligne,
                }
            })

            return Responder(res, HttpStatusCode.Ok, {
                nombre_non_configures: produits.filter(p => !p.configure).length,
                produits,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Configure/modifie le frais de transfert d'un produit pour cette coopérative - trace dans le journal d'audit. */
    configurer: async (req: Request, res: Response) => {
        const { idcooperative, idproduit } = req.params as any
        const { montant_cdf } = req.body as any
        const { currentuser } = req as any
        try {
            const montant = parseFloat(montant_cdf)
            const decision = validerFraisTransfert({ montant_cdf: montant })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            const avant = await FraisTransferts.findOne({ where: { id_cooperative: idcooperative, id_produit: idproduit } })

            const [ligne] = await FraisTransferts.upsert({
                id_cooperative: parseInt(idcooperative),
                id_produit: parseInt(idproduit),
                montant_cdf: montant,
                createdby: currentuser?.__id,
            }, { returning: true })

            Services.enregistrerAudit({
                entite: 'FraisTransfert', id_entite: (ligne?.toJSON ? ligne.toJSON() : ligne)?.id,
                action: avant ? 'modification' : 'creation',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: avant?.toJSON ? avant.toJSON() : null, apres: ligne?.toJSON ? ligne.toJSON() : ligne,
                contexte: 'fraistransfert',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, ligne)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
