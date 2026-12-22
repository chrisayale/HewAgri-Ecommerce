import { Request, Response } from "express";
import { PreparationsCommande } from "../__models/model.preparationscommande";
import { Commandes } from "../__models/model.commandes";
import { Configs } from "../__models/model.configs";
import { Cooperatives } from "../__models/model.cooperatives";
import { Transporteurs } from "../__models/model.transporteurs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { log } from "console";
import { Op } from "sequelize";
import { Produits } from "../__models/model.produits";
import { Typelivraisons } from "../__models/model.typelivraison";
import { Unites } from "../__models/model.unitemesures";
import { Users } from "../__models/model.users";
import { assemblerCommandesATraiter } from "../__helpers/helper.commandesatraiter";
import {
    peutAccepterOuRefuser,
    peutProposerPreparation,
    peutValiderPreparation,
    peutConfirmerPret,
    peutPreparerTransfert,
    peutDemarrerTransfert,
    calculerRisquePenalite,
    doitEnvoyerRappel,
} from "../__helpers/helper.preparationcommande";

/**
 * Workflow de préparation/transfert d'une commande marketplace (POS côté
 * coopérative, validation côté KivuGreen/Admin) - voir
 * helper.preparationcommande.ts pour les transitions et
 * model.preparationscommande.ts pour le schéma. Une ligne = une expédition
 * (transaction, id_cooperative), jamais une ligne Commandes individuelle.
 */

function resoudreIdCooperativeAppelant(req: Request): number | undefined {
    const { currentuser } = req as any;
    const roles: number[] = currentuser?.roles || [];
    if (roles.includes(1)) return parseInt(req.body.id_cooperative || req.query.id_cooperative as any) || currentuser?.id_cooperative;
    return currentuser?.id_cooperative;
}


export const __controllerPreparationsCommande = {
    /** Liste POS (coopérative ACTIVE de l'appelant) - "notification" nouvelle commande = etape 'nouvelle'. */
    list: async (req: Request, res: Response) => {
        const { etape } = req.query as any
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            const preparations = (await PreparationsCommande.findAll({
                where: { id_cooperative, ...(etape ? { etape } : {}) },
                order: [['id', 'DESC']],
            })).map((p: any) => p.toJSON())
            const transactions = preparations.map((p: any) => p.transaction)
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            // Lignes réelles : celles des expéditions + toute commande payée ou en
            // livraison de la coopérative (même sans expédition créée).
            const lignes = (await Commandes.findAll({
                where: {
                    id_cooperative,
                    ...(etape
                        ? { transaction: { [Op.in]: transactions.length ? transactions : [''] } }
                        : { [Op.or]: [{ state: { [Op.in]: [2, 3] } }, ...(transactions.length ? [{ transaction: { [Op.in]: transactions } }] : [])] }),
                },
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'shipped_to', 'createdAt', 'state',
                    'montant_commission_cooperative', 'montant_commission_kivugreen', 'montant_net_producteur', 'montant_net_cooperative', 'frais_transfert_total'],
                include: [
                    { model: Produits, required: false, attributes: ['id', 'tva', 'produit', 'image'] },
                    { model: Typelivraisons, required: false, attributes: ['id', 'type'] },
                    { model: Unites, required: false, attributes: ['id', 'unity'] },
                    { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'phone'] },
                ],
                order: [['id', 'ASC']],
            }) as any[]).map((l: any) => (typeof l?.toJSON === 'function' ? l.toJSON() : l))
            const { rows, synthese } = assemblerCommandesATraiter({ preparations, lignes })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows, synthese })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    accepter: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const decision = peutAccepterOuRefuser({ etape: (prepa.toJSON() as any).etape })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await prepa.update({ etape: 'acceptee' })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Refus de la commande : motif obligatoire + pénalité (Configs.penalite_refus_commande). */
    refuser: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const { motif_refus } = req.body as any
        if (!motif_refus) return Responder(res, HttpStatusCode.NotAcceptable, "Le motif de refus est requis.")
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const decision = peutAccepterOuRefuser({ etape: (prepa.toJSON() as any).etape })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const penalite_appliquee = (config?.toJSON() as any)?.penalite_refus_commande ?? 10000

            await prepa.update({ etape: 'refusee', motif_refus, penalite_appliquee })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** POS propose un créneau de fin de préparation (jour+heure) - soumis à validation KivuGreen/Admin. */
    proposerPreparation: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const { date_fin_preparation_proposee } = req.body as any
        if (!date_fin_preparation_proposee) return Responder(res, HttpStatusCode.NotAcceptable, "La date/heure de fin de préparation est requise.")
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const decision = peutProposerPreparation({ etape: (prepa.toJSON() as any).etape })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            await prepa.update({
                date_fin_preparation_proposee: new Date(date_fin_preparation_proposee),
                statut_validation_preparation: 'en_attente',
                motif_refus_preparation: null,
                dernier_rappel_le: null,
            })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** KivuGreen/Admin valide le créneau proposé. */
    validerPreparation: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id) } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Préparation introuvable.")
            const { date_fin_preparation_proposee, statut_validation_preparation } = prepa.toJSON() as any
            const decision = peutValiderPreparation({ date_fin_preparation_proposee, statut_validation_preparation })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await prepa.update({ statut_validation_preparation: 'validee', motif_refus_preparation: null })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** KivuGreen/Admin refuse le créneau proposé (motif obligatoire) - la coopérative doit reproposer. */
    refuserPreparation: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const { motif_refus_preparation } = req.body as any
        if (!motif_refus_preparation) return Responder(res, HttpStatusCode.NotAcceptable, "Le motif de refus du créneau est requis.")
        try {
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id) } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Préparation introuvable.")
            const { date_fin_preparation_proposee, statut_validation_preparation } = prepa.toJSON() as any
            const decision = peutValiderPreparation({ date_fin_preparation_proposee, statut_validation_preparation })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await prepa.update({ statut_validation_preparation: 'refusee', motif_refus_preparation })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Suivi Admin/KivuGreen de la préparation, toutes coopératives confondues :
     * chaque expédition (quel que soit son statut) et chaque commande payée ou en
     * livraison sans expédition, avec ses lignes, sa coopérative et son
     * transporteur. Les créneaux à valider ont statut_validation_preparation = 'en_attente'.
     */
    listPourAdmin: async (req: Request, res: Response) => {
        try {
            const preparations = (await PreparationsCommande.findAll({ order: [['id', 'DESC']] })).map((p: any) => p.toJSON())
            const transactions = preparations.map((p: any) => p.transaction).filter(Boolean)
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            const lignes = (await Commandes.findAll({
                where: { [Op.or]: [{ state: { [Op.in]: [2, 3] } }, ...(transactions.length ? [{ transaction: { [Op.in]: transactions } }] : [])] },
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'shipped_to', 'createdAt', 'state'],
                include: [
                    { model: Produits, required: false, attributes: ['id', 'produit', 'image'] },
                    { model: Typelivraisons, required: false, attributes: ['id', 'type'] },
                    { model: Unites, required: false, attributes: ['id', 'unity'] },
                    { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'phone'] },
                ],
                order: [['id', 'ASC']],
            }) as any[]).map((l: any) => (typeof l?.toJSON === 'function' ? l.toJSON() : l))
            const { rows, synthese } = assemblerCommandesATraiter({ preparations, lignes })
            const idsCoop = Array.from(new Set(rows.map((r: any) => Number(r.id_cooperative)).filter(Boolean)))
            const idsTransp = Array.from(new Set(rows.map((r: any) => Number(r.id_transporteur)).filter(Boolean)))
            const coops = idsCoop.length ? await Cooperatives.findAll({ where: { id: { [Op.in]: idsCoop } }, attributes: ['id', 'cooperative', 'phone', 'adresse'], raw: true }) as any[] : []
            const transps = idsTransp.length ? await Transporteurs.findAll({ where: { id: { [Op.in]: idsTransp } }, attributes: ['id', 'nom', 'phone'], raw: true }) as any[] : []
            const coopParId = new Map(coops.map((c: any) => [Number(c.id), c]))
            const transpParId = new Map(transps.map((t: any) => [Number(t.id), t]))
            const enrichies = rows.map((r: any) => ({ ...r, cooperative: coopParId.get(Number(r.id_cooperative)) || null, transporteur: transpParId.get(Number(r.id_transporteur)) || null }))
            return Responder(res, HttpStatusCode.Ok, {
                count: enrichies.length,
                rows: enrichies,
                synthese: { ...synthese, creneaux_a_valider: enrichies.filter((r: any) => r.statut_validation_preparation === 'en_attente').length },
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** POS confirme que tout est prêt (créneau déjà validé) -> passage au transfert. */
    confirmerPret: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const { etape, statut_validation_preparation } = prepa.toJSON() as any
            const decision = peutConfirmerPret({ etape, statut_validation_preparation })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await prepa.update({ etape: 'prete_transfert' })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Saisie chauffeur + plaque (+ transporteur partenaire optionnel) pour le transfert. */
    preparerTransfert: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const { chauffeur_nom, vehicule_plaque, id_transporteur } = req.body as any
        if (!chauffeur_nom || !vehicule_plaque) return Responder(res, HttpStatusCode.NotAcceptable, "Le chauffeur et la plaque du véhicule sont requis.")
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const decision = peutPreparerTransfert({ etape: (prepa.toJSON() as any).etape })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            if (id_transporteur) {
                const transporteur = await Transporteurs.findOne({ where: { id: id_transporteur, statut: 'active' } })
                if (!transporteur) return Responder(res, HttpStatusCode.NotAcceptable, "Transporteur partenaire introuvable ou inactif.")
            }

            // Sans transporteur saisi, on garde celui choisi par l'acheteur au panier
            // (pré-attribué au paiement, voir Services.notifierTransporteursCommande).
            const transporteurFinal = id_transporteur || (prepa.toJSON() as any).id_transporteur || null
            await prepa.update({ chauffeur_nom, vehicule_plaque, id_transporteur: transporteurFinal, etape: 'transfert_prepare' })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Bouton "Départ" : horodate le départ, marchandise en route vers KivuGreen. */
    demarrerDepart: async (req: Request, res: Response) => {
        const { id } = req.params as any
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const prepa = await PreparationsCommande.findOne({ where: { id: parseInt(id), id_cooperative } })
            if (!prepa) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable pour votre coopérative.")
            const { etape, chauffeur_nom, vehicule_plaque } = prepa.toJSON() as any
            const decision = peutDemarrerTransfert({ etape, chauffeur_nom, vehicule_plaque })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await prepa.update({ etape: 'en_route', date_depart: new Date() })
            return Responder(res, HttpStatusCode.Ok, prepa)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Rappels "quasi quotidiens" - appelé par le POS (ex. à l'ouverture de
     * l'écran) : renvoie les expéditions de SA coopérative nécessitant un
     * rappel maintenant, envoie un SMS et horodate dernier_rappel_le (au
     * plus un par 24h glissantes, voir helper.preparationcommande.ts).
     */
    rappels: async (req: Request, res: Response) => {
        try {
            const id_cooperative = resoudreIdCooperativeAppelant(req)
            if (!id_cooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            const rows = await PreparationsCommande.findAll({ where: { id_cooperative, etape: 'acceptee' } })
            const relances = []
            for (const r of rows) {
                const data = r.toJSON() as any
                if (doitEnvoyerRappel({ date_fin_preparation_proposee: data.date_fin_preparation_proposee, dernier_rappel_le: data.dernier_rappel_le, etape: data.etape })) {
                    await r.update({ dernier_rappel_le: new Date() })
                    const risque_penalite = calculerRisquePenalite({ date_fin_preparation_proposee: data.date_fin_preparation_proposee, etape: data.etape })
                    const coop = await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['phone', 'cooperative'] })
                    const { phone, cooperative } = (coop?.toJSON() as any) || {}
                    if (phone) {
                        Services.onSendSMS({
                            is_flash: false,
                            to: phone,
                            content: risque_penalite
                                ? `Bonjour ${cooperative}, le créneau de préparation de la commande ${data.transaction} est dépassé sans confirmation. Risque de pénalité, veuillez confirmer rapidement.`
                                : `Bonjour ${cooperative}, rappel : confirmez la préparation de la commande ${data.transaction} avant l'échéance prévue.`,
                        }).then(() => { }).catch((err: any) => log(err))
                    }
                    relances.push({ id: data.id, transaction: data.transaction, risque_penalite })
                }
            }
            return Responder(res, HttpStatusCode.Ok, { count: relances.length, rows: relances })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
