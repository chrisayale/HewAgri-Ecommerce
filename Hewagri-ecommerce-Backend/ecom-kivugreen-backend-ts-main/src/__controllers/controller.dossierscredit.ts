/**
 * Assemble un BROUILLON de dossier de crédit (profil membre) au format
 * attendu par kivugreen_rapport_credit, à partir des données déjà connues
 * de la plateforme. Ne prétend jamais que le dossier est complet : les
 * sections propres à CHAQUE demande (montant, échéances, garanties,
 * engagements, risques, pièces jointes, signataires) ne sont pas dans la
 * base - elles sont laissées vides et listées dans `_a_completer` pour
 * qu'un agent les renseigne avant d'appeler generer_dossier.py.
 */
import { Request, Response } from "express";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models/model.users";
import { Hasmembers } from "../__models/model.hasmembers";
import { Parcelles } from "../__models/model.parcelles";
import { Credits } from "../__models/model.credits";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Configs } from "../__models/model.configs";
import { Cooperatives } from "../__models/model.cooperatives";
import { Commandes } from "../__models/model.commandes";
import { mapCreditsAnterieurs, agregerSaisonsMembre, agregerSaisonsCooperative, calculerCompositionCooperative, calculerTauxRemboursementInterne } from "../__helpers/helper.dossierscredit";

export const __controllersDossiersCredit = {
    brouillonMembre: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_membre !")
        try {
            const user = await Users.findOne({ where: { id: id_membre } })
            if (!(user instanceof Users)) {
                return Responder(res, HttpStatusCode.NotFound, `Membre avec id:::${id_membre} introuvable !`)
            }
            const membre = user.toJSON() as any

            const [hasmember, parcellesRows, creditsRows, livraisonsRows, configs] = await Promise.all([
                Hasmembers.findOne({ where: { TblEcomUserId: id_membre } }),
                Parcelles.findAll({ where: { id_user: id_membre } }),
                Credits.findAll({ where: { id_user: id_membre }, order: [['id', 'ASC']] }),
                Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre }, order: [['id', 'ASC']] }),
                Configs.findOne({ where: { id: 1 } }),
            ])

            const vieCoop = hasmember instanceof Hasmembers ? hasmember.toJSON() as any : null
            const taux_usd_cdf = configs instanceof Configs ? (configs.toJSON() as any).taux_change : undefined

            const saisonsAgregees = agregerSaisonsMembre(livraisonsRows.map(l => l.toJSON() as any))
            const saisons = saisonsAgregees.map(s => ({
                code: s.code,
                annee: s.annee,
                quantite_vendue_kg: s.quantite_vendue_kg,
                ventes_cdf: s.ventes_cdf,
            }))

            const credits_anterieurs = mapCreditsAnterieurs(creditsRows.map(c => c.toJSON() as any))

            // Champs que la plateforme ne connaît pas et qui sont propres à
            // la demande en cours - un agent doit les compléter avant
            // generer_dossier.py (qui refusera sinon avec un message clair,
            // voir kivugreen_rapport/analyse.py `_valider`).
            const _a_completer: string[] = [
                'demande.montant_cdf', 'demande.echeances', 'demande.taux_cout_total',
                'garanties', 'engagements', 'risques', 'pieces_jointes',
                'consentement', 'signataires', 'institution', 'lieu_emission',
            ]
            if (saisons.length === 0) {
                _a_completer.push('saisons (aucune livraison enregistrée pour ce membre)')
            } else if (saisonsAgregees.some(s => s.lignes_sans_prix > 0)) {
                _a_completer.push('saisons[].ventes_cdf (prix historique inconnu pour certaines livraisons antérieures à ce correctif)')
            }
            if (membre.statut_verification !== 'verifie') {
                _a_completer.push('pieces_disponibles.identite_verifiee (KYC pas encore vérifié par un agent)')
            }

            const dossier = {
                type: 'membre',
                reference: `BROUILLON-MBR-${id_membre}`,
                date_emission: new Date().toISOString().slice(0, 10),
                lieu_emission: null,
                taux_usd_cdf,
                demo: false,
                institution: null,
                demandeur: {
                    nom: membre.nom,
                    postnom: membre.postnom,
                    prenom: membre.prenom,
                    phone: membre.phone,
                    email: membre.email,
                    membre_depuis: membre.annee_adhesion ? `${membre.annee_adhesion}-01-01` : null,
                },
                parcelles: parcellesRows.map(p => p.toJSON()),
                saisons,
                vie_cooperative: vieCoop ? { cotisations_a_jour: vieCoop.is_payed === 1 } : null,
                credits_anterieurs,
                pieces_disponibles: {
                    identite_verifiee: membre.statut_verification === 'verifie',
                    consentement: !!membre.consent_accepted,
                },
                demande: {},
                garanties: [],
                engagements: [],
                risques: [],
                pieces_jointes: [],
                _a_completer,
            }

            return Responder(res, HttpStatusCode.Ok, dossier)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Les deux SEULS indicateurs de gouvernance/remboursement interne
     * réellement calculables aujourd'hui pour une coopérative (voir le
     * rapport de préparation bancaire) : composition (membres/femmes,
     * via Hasmembers+Users) et taux de remboursement interne (via les
     * crédits 'member' déjà clôturés). Le reste (AG, comité, audit,
     * assurance récolte...) n'a aucune donnée source - jamais fabriqué,
     * toujours listé dans `_a_completer`.
     */
    indicateursCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        try {
            const [creditsRows, hasmembersRows] = await Promise.all([
                Credits.findAll({ where: { id_cooperative, type_credit: 'member' } }),
                Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
            ])

            const userIds = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
            const usersRows = userIds.length ? await Users.findAll({ where: { id: userIds }, attributes: ['id', 'sexe'] }) : []

            const taux_remboursement_interne_pct = calculerTauxRemboursementInterne(creditsRows.map(c => c.toJSON() as any))
            const composition = calculerCompositionCooperative(usersRows.map(u => u.toJSON() as any))

            const _a_completer: string[] = [
                'date_creation', 'derniere_assemblee', 'comite_membres',
                'comptabilite_tenue', 'etats_financiers_audites', 'assurance_recolte',
            ]
            if (taux_remboursement_interne_pct === null) {
                _a_completer.unshift('taux_remboursement_interne_pct (aucun crédit membre encore clôturé)')
            }

            return Responder(res, HttpStatusCode.Ok, {
                taux_remboursement_interne_pct,
                ...composition,
                _a_completer,
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Même logique que brouillonMembre, côté coopérative. Contrairement au
     * membre, les ventes (Commandes) ont déjà un prix réel figé par
     * transaction - aucune incertitude de prix à signaler ici. En revanche
     * la gouvernance (date_creation, AG, comité, audit...) n'a toujours
     * aucune donnée source : listée dans `_a_completer`, jamais fabriquée.
     */
    brouillonCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        try {
            const coop = await Cooperatives.findOne({ where: { id: id_cooperative } })
            if (!(coop instanceof Cooperatives)) {
                return Responder(res, HttpStatusCode.NotFound, `Coopérative avec id:::${id_cooperative} introuvable !`)
            }
            const cooperative = coop.toJSON() as any

            const [commandesRows, creditsCoopRows, creditsMembreRows, hasmembersRows, configs] = await Promise.all([
                Commandes.findAll({ where: { id_cooperative } }),
                Credits.findAll({ where: { id_cooperative, type_credit: 'cooperative' }, order: [['id', 'ASC']] }),
                Credits.findAll({ where: { id_cooperative, type_credit: 'member' } }),
                Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
                Configs.findOne({ where: { id: 1 } }),
            ])

            const userIds = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
            const usersRows = userIds.length ? await Users.findAll({ where: { id: userIds }, attributes: ['id', 'sexe'] }) : []

            const taux_usd_cdf = configs instanceof Configs ? (configs.toJSON() as any).taux_change : undefined
            const saisons = agregerSaisonsCooperative(commandesRows.map(c => c.toJSON() as any))
            const credits_anterieurs = mapCreditsAnterieurs(creditsCoopRows.map(c => c.toJSON() as any))
            const taux_remboursement_interne_pct = calculerTauxRemboursementInterne(creditsMembreRows.map(c => c.toJSON() as any))
            const composition = calculerCompositionCooperative(usersRows.map(u => u.toJSON() as any))

            const _a_completer: string[] = [
                'cooperative.date_creation', 'cooperative.derniere_assemblee', 'cooperative.comite_membres',
                'cooperative.comptabilite_tenue', 'pieces_disponibles.etats_financiers_audites', 'pieces_disponibles.assurance_recolte',
                'pieces_disponibles.agrement_verifie (isformel est une déclaration, pas une vérification documentaire)',
                'demande.montant_cdf', 'demande.echeances', 'demande.taux_cout_total',
                'garanties', 'engagements', 'risques', 'pieces_jointes', 'consentement', 'signataires', 'institution', 'lieu_emission',
            ]
            if (saisons.length === 0) {
                _a_completer.push('saisons (aucune commande enregistrée pour cette coopérative)')
            }
            if (taux_remboursement_interne_pct === null) {
                _a_completer.push('cooperative.taux_remboursement_interne_pct (aucun crédit membre encore clôturé)')
            }

            const dossier = {
                type: 'cooperative',
                reference: `BROUILLON-COOP-${id_cooperative}`,
                date_emission: new Date().toISOString().slice(0, 10),
                lieu_emission: null,
                taux_usd_cdf,
                demo: false,
                institution: null,
                cooperative: {
                    cooperative: cooperative.cooperative,
                    sigle: cooperative.sigle,
                    adresse: cooperative.adresse,
                    phone: cooperative.phone,
                    email: cooperative.email,
                    num_enregistrement: cooperative.num_enregistrement,
                    membres_actifs: composition.membres_actifs,
                    femmes: composition.femmes,
                    taux_remboursement_interne_pct,
                },
                saisons,
                credits_anterieurs,
                pieces_disponibles: {
                    // isformel est une déclaration en base, pas une vérification
                    // documentaire à part - traité comme une déclaration, pas une
                    // preuve d'agrément vérifié.
                    agrement_verifie: false,
                },
                demande: {},
                garanties: [],
                engagements: [],
                risques: [],
                pieces_jointes: [],
                _a_completer,
            }

            return Responder(res, HttpStatusCode.Ok, dossier)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}
