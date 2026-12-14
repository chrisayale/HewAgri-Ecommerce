import { Request, Response } from "express";
import { ControleQualites } from "../__models/model.controlequalite";
import { PreparationsCommande } from "../__models/model.preparationscommande";
import { Commandes } from "../__models/model.commandes";
import { Cooperatives } from "../__models/model.cooperatives";
import { Configs } from "../__models/model.configs";
import { Typelivraisons } from "../__models/model.typelivraison";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { fillphone } from "../__helpers/helper.fillphone";
import { evaluerConformite, statutPaiementApres, peutProgrammerPaiement, marquerAnomalieResolue, Anomalie } from "../__helpers/helper.controlequalite";
import { validerJustification } from "../__helpers/helper.auditlog";
import { log } from "console";

/**
 * Contrôle qualité/quantité à l'arrivée à l'entrepôt KivuGreen - voir
 * helper.controlequalite.ts et model.controlequalite.ts. Conditionne le
 * reversement à la coopérative (voir controller.reversements.ts) et
 * déclenche les notifications POS/SMS coopérative + SMS acheteur.
 */

function lireAnomalies(raw?: string | null): Anomalie[] {
    if (!raw) return []
    try { return JSON.parse(raw) } catch { return [] }
}

export const __controllerControleQualite = {
    /**
     * Enregistre le résultat du contrôle à l'arrivée (quantité reçue +
     * anomalies éventuelles) - réservé à l'entrepôt KivuGreen
     * (platformAdminOnly). Notifie la coopérative (SMS) du résultat.
     */
    effectuerControle: async (req: Request, res: Response) => {
        const { id_preparation } = req.params as any
        const { quantite_recue, anomalies, penalite_montant, motif_penalite } = req.body as any
        const { currentuser } = req as any
        try {
            // Antifraude : une pénalité ne peut jamais être appliquée sans
            // justification écrite (voir helper.auditlog.ts).
            if (penalite_montant !== undefined && penalite_montant !== null) {
                const decisionJustif = validerJustification({ justification: motif_penalite })
                if (!decisionJustif.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decisionJustif.motif_rejet)
            }

            const prepa = await PreparationsCommande.findOne({ where: { id: id_preparation } })
            if (!(prepa instanceof PreparationsCommande)) return Responder(res, HttpStatusCode.NotFound, "Expédition introuvable.")
            const { etape, transaction, id_cooperative } = prepa.toJSON() as any
            if (etape !== 'en_route') return Responder(res, HttpStatusCode.NotAcceptable, `L'expédition doit être en route avant son contrôle à l'arrivée (étape actuelle : ${etape}).`)

            const dejaControlee = await ControleQualites.findOne({ where: { id_preparation } })
            if (dejaControlee) return Responder(res, HttpStatusCode.Conflict, "Cette expédition a déjà été contrôlée.")

            const lignes = await Commandes.findAll({ where: { transaction, id_cooperative }, attributes: ['qte'] })
            const quantite_attendue = lignes.reduce((s, l) => s + (Number((l.toJSON() as any).qte) || 0), 0)

            const anomaliesObjs: Anomalie[] = (Array.isArray(anomalies) ? anomalies : []).map((description: string) => ({ description, resolu: false }))
            const statut_conformite = evaluerConformite({ quantite_attendue, quantite_recue: parseFloat(quantite_recue), anomalies: anomaliesObjs })
            const statut_paiement = statutPaiementApres({ statut_conformite, anomalies: anomaliesObjs, penalite_montant })

            const controle = await ControleQualites.create({
                id_preparation: parseInt(id_preparation),
                transaction, id_cooperative,
                quantite_attendue,
                quantite_recue: parseFloat(quantite_recue),
                statut_conformite,
                anomalies: JSON.stringify(anomaliesObjs),
                penalite_montant: penalite_montant !== undefined ? parseFloat(penalite_montant) : null,
                statut_paiement,
                id_validateur: currentuser?.__id,
                createdby: currentuser?.__id,
            })

            Services.enregistrerAudit({
                entite: 'ControleQualite', id_entite: (controle.toJSON() as any)?.id, action: 'creation',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: null, apres: controle.toJSON(), justification: motif_penalite || null, contexte: 'controlequalite',
            }).then(() => { }).catch(() => { })

            const coop = await Cooperatives.findOne({ where: { id: id_cooperative } })
            const coopPhone = (coop?.toJSON() as any)?.phone
            if (coopPhone) {
                const message = statut_conformite === 'conforme'
                    ? `Contrôle qualité/quantité réussi pour votre expédition (réf. ${transaction}) : marchandise conforme. Le paiement sera bientôt programmé.`
                    : `Contrôle qualité/quantité : votre expédition (réf. ${transaction}) est NON CONFORME.${anomaliesObjs.length ? ' Anomalies signalées : ' + anomaliesObjs.map(a => a.description).join(', ') + '.' : ''}${penalite_montant ? ` Pénalité appliquée : ${penalite_montant}.` : ''} Consultez votre POS pour le détail.`
                Services.onSendSMS({ is_flash: false, to: fillphone({ phone: coopPhone }), content: message, contexte: 'controlequalite_resultat', reference: transaction }).then(() => { }).catch(() => { })
            }

            return Responder(res, HttpStatusCode.Ok, controle)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Marque une anomalie (par index) comme réparée/corrigée. */
    resoudreAnomalie: async (req: Request, res: Response) => {
        const { id, index } = req.params as any
        try {
            const controle = await ControleQualites.findOne({ where: { id } })
            if (!(controle instanceof ControleQualites)) return Responder(res, HttpStatusCode.NotFound, "Contrôle introuvable.")
            const { anomalies: anomaliesRaw, statut_conformite, penalite_montant } = controle.toJSON() as any
            const anomalies = lireAnomalies(anomaliesRaw)
            const idx = parseInt(index)
            if (isNaN(idx) || idx < 0 || idx >= anomalies.length) return Responder(res, HttpStatusCode.NotAcceptable, "Anomalie introuvable à cet index.")

            const avant = controle.toJSON() as any
            const anomaliesMaj = marquerAnomalieResolue(anomalies, idx)
            const statut_paiement = statutPaiementApres({ statut_conformite, anomalies: anomaliesMaj, penalite_montant })
            await controle.update({ anomalies: JSON.stringify(anomaliesMaj), statut_paiement })

            Services.enregistrerAudit({
                entite: 'ControleQualite', id_entite: avant.id, action: 'resolution_anomalie',
                avant, apres: controle.toJSON(), contexte: 'controlequalite',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, controle)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Programme le jour/heure de paiement une fois le paiement autorisé
     * (conforme, ou pénalité actée + anomalies résolues) - déclenche la
     * notification POS/SMS coopérative (jour/heure) ET le SMS acheteur
     * (retrait entrepôt ou livraison + contact WhatsApp).
     */
    programmerPaiement: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const { date_paiement_prevue } = req.body as any
        try {
            const controle = await ControleQualites.findOne({ where: { id } })
            if (!(controle instanceof ControleQualites)) return Responder(res, HttpStatusCode.NotFound, "Contrôle introuvable.")
            const { statut_paiement, transaction, id_cooperative } = controle.toJSON() as any

            const decision = peutProgrammerPaiement({ statut_paiement, date_paiement_prevue })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            const avant = controle.toJSON() as any
            await controle.update({ statut_paiement: 'programme', date_paiement_prevue: new Date(date_paiement_prevue) })

            Services.enregistrerAudit({
                entite: 'ControleQualite', id_entite: avant.id, action: 'programmation_paiement',
                acteur_id: (req as any).currentuser?.__id, avant, apres: controle.toJSON(), contexte: 'controlequalite',
            }).then(() => { }).catch(() => { })

            const dateLisible = new Date(date_paiement_prevue).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

            const coop = await Cooperatives.findOne({ where: { id: id_cooperative } })
            const coopPhone = (coop?.toJSON() as any)?.phone
            if (coopPhone) {
                Services.onSendSMS({
                    is_flash: false, to: fillphone({ phone: coopPhone }),
                    content: `Votre expédition (réf. ${transaction}) est validée. Paiement programmé le ${dateLisible}. Consultez votre POS pour le suivi.`,
                    contexte: 'paiement_coop_jour_heure', reference: transaction,
                }).then(() => { }).catch(() => { })
            }

            const premiereLigne = await Commandes.findOne({ where: { transaction }, attributes: ['payament_phone', 'type_livraison'] })
            if (premiereLigne) {
                const { payament_phone, type_livraison } = premiereLigne.toJSON() as any
                const typeRow = type_livraison ? await Typelivraisons.findOne({ where: { id: type_livraison }, attributes: ['type'] }) : null
                const libelleLivraison = (typeRow?.toJSON() as any)?.type
                const configRow = await Configs.findOne({ order: [['id', 'DESC']] })
                const whatsapp = (configRow?.toJSON() as any)?.whatsapp_contact
                if (payament_phone) {
                    Services.onSendSMS({
                        is_flash: false, to: fillphone({ phone: payament_phone }),
                        content: `Votre commande (réf. ${transaction}) a été validée par notre entrepôt.${libelleLivraison ? ` Modalité : ${libelleLivraison}.` : ' Vous pouvez venir la récupérer à l\'entrepôt ou vous faire livrer.'} Pour plus d'infos, contactez-nous sur WhatsApp${whatsapp ? ` au ${whatsapp}` : ''}.`,
                        contexte: 'notification_acheteur', reference: transaction,
                    }).then(() => { }).catch(() => { })
                }
            }

            return Responder(res, HttpStatusCode.Ok, controle)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Lecture (POS coopérative ou Admin) du contrôle d'une expédition - la
     * coopérative ne peut lire QUE le contrôle de SES propres expéditions
     * (voir middleware.cooperativeIsolation.ts, même logique inline que
     * controller.preparationscommande.ts resoudreIdCooperativeAppelant).
     */
    getByPreparation: async (req: Request, res: Response) => {
        const { id_preparation } = req.params as any
        const { currentuser } = req as any
        try {
            const controle = await ControleQualites.findOne({ where: { id_preparation } })
            if (!(controle instanceof ControleQualites)) return Responder(res, HttpStatusCode.NotFound, "Aucun contrôle enregistré pour cette expédition.")
            const { id_cooperative } = controle.toJSON() as any
            const roles: number[] = currentuser?.roles || []
            if (!roles.includes(1) && id_cooperative !== currentuser?.id_cooperative) {
                return Responder(res, HttpStatusCode.Forbidden, "Ce contrôle qualité/quantité appartient à une autre coopérative.")
            }
            return Responder(res, HttpStatusCode.Ok, { ...(controle.toJSON() as any), anomalies: lireAnomalies((controle.toJSON() as any).anomalies) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
