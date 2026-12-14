import { fillphone } from "../__helpers/helper.fillphone";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models";
import { Transporteurs } from "../__models/model.transporteurs";
import { PreparationsCommande } from "../__models/model.preparationscommande";
import { Request, Response } from "express";
import { hashPWD } from "../__helpers/helper.passwords";
import { randomLongNumber } from "../__helpers/helper.random";
import { Services } from "../__services/serives.all";
import { peutTraiterDemande, construireMessageCompteCree } from "../__helpers/helper.partenaires";
import { v4 as uuidv4 } from 'uuid';
import { log } from "console";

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

    /** Formulaire "Devenir transporteur" (e-commerce, public, whitelisted). */
    demande: async (req: Request, res: Response) => {
        const { nom, email, phone, description } = req.body as any
        const { currentuser } = req as any
        if (!nom || !phone) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : nom, phone.")
        try {
            const transporteur = await Transporteurs.create({
                nom, email, phone: fillphone({ phone }), description,
                statut: 'en_attente',
                demande_par: currentuser?.__id,
            })
            return Responder(res, HttpStatusCode.Created, transporteur)
        } catch (error) {
            return Responder(res, HttpStatusCode.Conflict, error)
        }
    },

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

    /** Création du compte de connexion (super_admin) - PIN généré + SMS identifiant/PIN, voir controller.banks.ts creerCompte(). */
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

            const pin = randomLongNumber({ length: 6 })
            const pwd = await hashPWD({ plaintext: pin })
            const user = await Users.create({
                uuid: uuidv4(),
                nom: nom || nomTransporteur,
                postnom: postnom || '---',
                phone: fillphone({ phone }),
                email,
                password: pwd,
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
                content: construireMessageCompteCree({ identifiant: fillphone({ phone }), pin, nom: nomTransporteur }),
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
