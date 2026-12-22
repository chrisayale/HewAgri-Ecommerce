import { fillphone } from "../__helpers/helper.fillphone";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models";
import { Transporteurs } from "../__models/model.transporteurs";
import { PreparationsCommande } from "../__models/model.preparationscommande";
import { Request, Response } from "express";
import { hashPWD } from "../__helpers/helper.passwords";
import { Services } from "../__services/serives.all";
import { peutTraiterDemande, construireMessageCompteTransporteur, normaliserDemandeTransporteur, lireTrajets, basculerTrajet, conserverPauses } from "../__helpers/helper.partenaires";
import { genererCodeChiffres, pinTropSimple } from "../__helpers/helper.verroupin";
import { v4 as uuidv4 } from 'uuid';
import { log } from "console";
import { chargerReseau } from "./controller.centres";

// Voir startup.seed.ts seedRoles - identificatoire, même philosophie que
// ROLE_BANQUE_PARTENAIRE (controller.banks.ts).
const ROLE_TRANSPORTEUR = 8

export const __controllerTransporteurs = {
    /**
     * Transporteurs ACTIFS, champs minimaux - utilisé par le POS pour
     * associer un transporteur partenaire lors du transfert (voir
     * controller.preparationscommande.ts preparerTransfert()). Volontairement
     * accessible à tout utilisateur authentifié (pas platformAdminOnly) :
     * une simple liste de sélection, aucune donnée sensible.
     */
    listActifs: async (req: Request, res: Response) => {
        try {
            const rows = await Transporteurs.findAll({ where: { statut: 'active' }, attributes: ['id', 'nom'], order: [['nom', 'ASC']] })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: rows.map(r => r.toJSON()) })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    list: async (req: Request, res: Response) => {
        const { statut } = req.query as any
        try {
            Transporteurs.belongsTo(Users, { foreignKey: "id_responsable" })
            const { rows, count } = await Transporteurs.findAndCountAll({
                order: [['id', 'DESC']],
                where: statut ? { statut } : {},
                include: [{ model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email'] }]
            })
            return Responder(res, HttpStatusCode.Ok, { count, rows })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    update: async (req: Request, res: Response) => {
        const { idtransporteur } = req.params as any
        const { phone } = req.body as any
        try {
            await Transporteurs.update({
                ...req.body,
                ...(phone ? { phone: fillphone({ phone }) } : {}),
            }, { where: { id: parseInt(idtransporteur) } })
            return Responder(res, HttpStatusCode.Ok, { message: "Transporteur mis à jour." })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    delete: async (req: Request, res: Response) => {
        const { idtransporteur } = req.params as any
        try {
            await Transporteurs.destroy({ where: { id: parseInt(idtransporteur) } })
            return Responder(res, HttpStatusCode.Ok, `Transporteur ${idtransporteur} supprimé.`)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Formulaire public « Devenir transporteur » (espace transporteur de
     * kivugreen.cd) : nom, contact, trajets et prix par kg ou par sac.
     * Le transporteur reste « en attente » jusqu'à la validation par
     * l'administrateur (création du compte, voir creerCompte()).
     * Une demande encore en attente pour le même numéro est mise à jour
     * au lieu d'être dupliquée.
     */
    demande: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        const r = normaliserDemandeTransporteur(req.body, await chargerReseau({ actifs: true }).catch(() => []))
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        const MERCI = "Merci ! Votre demande est enregistrée. L'équipe HewAgri l'examine et vous recevrez votre code de connexion par SMS dès sa validation."
        if (r.robot) return Responder(res, HttpStatusCode.Created, MERCI)
        const d = r.demande!
        const phone = fillphone({ phone: d.phone })
        try {
            const existant = await Transporteurs.findOne({
                where: { phone, statut: ['en_attente', 'active', 'inactive'] },
                order: [['id', 'DESC']],
            })
            const statut = existant ? (existant.toJSON() as any).statut : null
            if (statut === 'active' || statut === 'inactive')
                return Responder(res, HttpStatusCode.Conflict, "Ce numéro est déjà enregistré comme transporteur partenaire. Connectez-vous à l'espace transporteur.")
            const valeurs = { ...d, phone, demande_par: currentuser?.__id ?? null }
            if (existant) {
                await existant.update(valeurs as any)
                return Responder(res, HttpStatusCode.Ok, "Votre demande en attente a été mise à jour. L'équipe HewAgri l'examine et vous recevrez votre code de connexion par SMS dès sa validation.")
            }
            await Transporteurs.create({ ...valeurs, statut: 'en_attente' } as any)
            return Responder(res, HttpStatusCode.Created, MERCI)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "La demande n'a pas pu être enregistrée. Réessayez dans un instant.")
        }
    },

    /** Rejet d'une demande en attente, avec motif (admin plateforme). */
    rejeter: async (req: Request, res: Response) => {
        const { idtransporteur } = req.params as any
        const { motif_rejet } = req.body as any
        if (!motif_rejet) return Responder(res, HttpStatusCode.NotAcceptable, "Le motif de rejet est requis.")
        try {
            const transporteur = await Transporteurs.findOne({ where: { id: parseInt(idtransporteur) } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Transporteur introuvable.")
            const decision = peutTraiterDemande({ statut: (transporteur.toJSON() as any).statut })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await transporteur.update({ statut: 'rejetee', motif_rejet })
            return Responder(res, HttpStatusCode.Ok, transporteur)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Création du compte de connexion (super_admin) : code PIN à 4 chiffres
     * généré + SMS identifiant/PIN. Le transporteur se connecte sur le site
     * par numéro + PIN (controller.users.ts signinpin()).
     */
    creerCompte: async (req: Request, res: Response) => {
        const { idtransporteur } = req.params as any
        const { nom, postnom } = req.body as any
        try {
            const transporteur = await Transporteurs.findOne({ where: { id: parseInt(idtransporteur) } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Transporteur introuvable.")
            const { statut, phone, email, nom: nomTransporteur, id_responsable } = transporteur.toJSON() as any
            if (id_responsable) return Responder(res, HttpStatusCode.Conflict, "Ce transporteur a déjà un compte de connexion.")
            if (statut === 'rejetee') return Responder(res, HttpStatusCode.NotAcceptable, "Cette demande a été rejetée, impossible de créer un compte.")
            if (!phone) return Responder(res, HttpStatusCode.NotAcceptable, "Ce transporteur n'a aucun numéro de téléphone pour recevoir le PIN par SMS.")
            // Le numéro sert d'identifiant de connexion (unique) : on refuse proprement plutôt qu'une erreur SQL.
            const dejaPris = await Users.findOne({ where: { phone: fillphone({ phone }) }, attributes: ['id'], paranoid: false })
            if (dejaPris) return Responder(res, HttpStatusCode.Conflict, `Le numéro ${phone} est déjà utilisé par un autre compte. Modifiez le téléphone de ce transporteur avant de créer son compte.`)

            let pin = genererCodeChiffres(4)
            while (pinTropSimple(pin)) pin = genererCodeChiffres(4)
            const pwd = await hashPWD({ plaintext: pin })
            const user = await Users.create({
                uuid: uuidv4(),
                nom: nom || nomTransporteur,
                postnom: postnom || '---',
                phone: fillphone({ phone }),
                email,
                password: pwd,
                pin_hash: pwd,
                isvalidated: 1,
            })
            await Services.addRoleToUser({
                inputs: { idroles: [ROLE_TRANSPORTEUR], iduser: (user as any).id },
                transaction: undefined as any,
                cb: () => { },
            })
            await transporteur.update({ id_responsable: (user as any).id, statut: 'active', motif_rejet: null })

            Services.onSendSMS({
                is_flash: false,
                to: phone,
                content: construireMessageCompteTransporteur({ identifiant: fillphone({ phone }), pin, nom: nomTransporteur }),
            }).then(() => { }).catch((err: any) => log(err))

            return Responder(res, HttpStatusCode.Ok, { message: `Compte créé, PIN envoyé par SMS au ${phone}.`, transporteur })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    activerDesactiver: async (req: Request, res: Response) => {
        const { idtransporteur } = req.params as any
        try {
            const transporteur = await Transporteurs.findOne({ where: { id: parseInt(idtransporteur) } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Transporteur introuvable.")
            const { statut } = transporteur.toJSON() as any
            if (statut !== 'active' && statut !== 'inactive') return Responder(res, HttpStatusCode.NotAcceptable, "Seul un transporteur actif ou inactif peut changer de statut ici.")
            await transporteur.update({ statut: statut === 'active' ? 'inactive' : 'active' })
            return Responder(res, HttpStatusCode.Ok, transporteur)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Profil du transporteur de l'appelant (espace transporteur e-commerce). */
    moncompte: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const transporteur = await Transporteurs.findOne({ where: { id_responsable: currentuser?.__id } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Aucun transporteur associé à votre compte.")
            return Responder(res, HttpStatusCode.Ok, transporteur)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Le transporteur connecté modifie lui-même ses informations et ses
     * trajets (prix, délai de livraison). Le téléphone n'est pas modifiable
     * ici : c'est son identifiant de connexion (à changer par HewAgri).
     * Les changements s'appliquent tout de suite ; l'admin voit toujours
     * les trajets à jour dans sa liste des transporteurs.
     */
    modifierMonCompte: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous pour modifier votre espace transporteur.")
        try {
            const transporteur = await Transporteurs.findOne({ where: { id_responsable: currentuser.__id } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Aucun transporteur associé à votre compte.")
            const actuel = transporteur.toJSON() as any
            const r = normaliserDemandeTransporteur({ ...req.body, phone: actuel.phone, site_web: '' }, await chargerReseau({ actifs: true }))
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            const { nom, contact_nom, email, description } = r.demande!
            // Le formulaire ne gère pas la pause : chaque trajet garde son état (actif / en pause).
            const trajets = conserverPauses(r.demande!.trajets, lireTrajets(actuel.trajets))
            await transporteur.update({ nom, contact_nom, email, description, trajets } as any)
            return Responder(res, HttpStatusCode.Ok, transporteur)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Vos modifications n'ont pas pu être enregistrées. Réessayez dans un instant.")
        }
    },

    /**
     * Le transporteur connecté met un de ses trajets en pause (pas de véhicule,
     * panne…) ou le réactive. En pause, le trajet n'est plus proposé au panier
     * (helper.trajets.ts tarifsSurReseau) ; réactivé, il revient aussitôt.
     * Corps : { id_trajet, unite: 'kg'|'sac', actif: boolean, motif? }.
     */
    basculerMonTrajet: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous pour gérer vos trajets.")
        try {
            const transporteur = await Transporteurs.findOne({ where: { id_responsable: currentuser.__id } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.NotFound, "Aucun transporteur associé à votre compte.")
            const { id_trajet, unite, actif, motif } = (req.body || {}) as any
            const r = basculerTrajet(lireTrajets((transporteur.toJSON() as any).trajets), { id_trajet, unite, actif, motif, maintenant: new Date().toISOString() })
            if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
            await transporteur.update({ trajets: r.trajets } as any)
            return Responder(res, HttpStatusCode.Ok, transporteur)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le trajet n'a pas pu être mis à jour. Réessayez dans un instant.")
        }
    },

    /** Suivi des transferts/trajets assignés à CE transporteur (espace transporteur). */
    mesTrajets: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const transporteur = await Transporteurs.findOne({ where: { id_responsable: currentuser?.__id } })
            if (!(transporteur instanceof Transporteurs)) return Responder(res, HttpStatusCode.Forbidden, "Aucun transporteur associé à votre compte.")
            const { id } = transporteur.toJSON() as any
            const rows = await PreparationsCommande.findAll({ where: { id_transporteur: id }, order: [['id', 'DESC']] })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: rows.map(r => r.toJSON()) })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
