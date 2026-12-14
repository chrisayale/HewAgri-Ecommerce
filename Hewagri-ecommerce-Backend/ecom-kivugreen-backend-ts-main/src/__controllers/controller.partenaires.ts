import { fillphone } from "../__helpers/helper.fillphone";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models";
import { Partenaires } from "../__models/model.partenaires";
import { Request, Response } from "express";
import { hashPWD } from "../__helpers/helper.passwords";
import { randomLongNumber } from "../__helpers/helper.random";
import { Services } from "../__services/serives.all";
import { peutTraiterDemande, construireMessageCompteCree } from "../__helpers/helper.partenaires";
import { v4 as uuidv4 } from 'uuid';
import { log } from "console";

// Voir startup.seed.ts seedRoles - identificatoire uniquement (même
// philosophie que ROLE_BANQUE_PARTENAIRE dans controller.banks.ts).
const ROLE_PARTENAIRE = 7

export const __controllerPartenaires = {
    list: async (req: Request, res: Response) => {
        const { statut, type } = req.query as any
        try {
            Partenaires.belongsTo(Users, { foreignKey: "id_responsable" })
            const where: any = {}
            if (statut) where.statut = statut
            if (type) where.type = type
            const { rows, count } = await Partenaires.findAndCountAll({
                order: [['id', 'DESC']],
                where,
                include: [{ model: Users, required: false, attributes: ["id", "nom", "postnom", "prenom", "phone", "email"] }]
            })
            return Responder(res, HttpStatusCode.Ok, { count, rows })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    add: async (req: Request, res: Response) => {
        const { phone } = req.body as any
        const { currentuser } = req as any
        try {
            const partenaire = await Partenaires.create({
                ...req.body,
                ...(phone ? { phone: fillphone({ phone }) } : {}),
                statut: 'active',
                createdby: currentuser?.__id,
            })
            return Responder(res, HttpStatusCode.Ok, partenaire)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    update: async (req: Request, res: Response) => {
        const { idpartenaire } = req.params as any
        const { phone } = req.body as any
        try {
            await Partenaires.update({
                ...req.body,
                ...(phone ? { phone: fillphone({ phone }) } : {}),
            }, { where: { id: parseInt(idpartenaire) } })
            return Responder(res, HttpStatusCode.Ok, { message: "Partenaire mis à jour." })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    delete: async (req: Request, res: Response) => {
        const { idpartenaire } = req.params as any
        try {
            await Partenaires.destroy({ where: { id: parseInt(idpartenaire) } })
            return Responder(res, HttpStatusCode.Ok, `Partenaire ${idpartenaire} supprimé.`)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Demande PUBLIQUE de partenariat (whitelisted dans middleware.cookies.ts). */
    demande: async (req: Request, res: Response) => {
        const { nom, type, email, phone, description } = req.body as any
        const { currentuser } = req as any
        if (!nom) return Responder(res, HttpStatusCode.NotAcceptable, "Ce champ est requis : nom.")
        try {
            const partenaire = await Partenaires.create({
                nom, type, email, phone: phone ? fillphone({ phone }) : undefined, description,
                statut: 'en_attente',
                demande_par: currentuser?.__id,
            })
            return Responder(res, HttpStatusCode.Created, partenaire)
        } catch (error) {
            return Responder(res, HttpStatusCode.Conflict, error)
        }
    },

    rejeter: async (req: Request, res: Response) => {
        const { idpartenaire } = req.params as any
        const { motif_rejet } = req.body as any
        if (!motif_rejet) return Responder(res, HttpStatusCode.NotAcceptable, "Le motif de rejet est requis.")
        try {
            const partenaire = await Partenaires.findOne({ where: { id: parseInt(idpartenaire) } })
            if (!(partenaire instanceof Partenaires)) return Responder(res, HttpStatusCode.NotFound, "Partenaire introuvable.")
            const decision = peutTraiterDemande({ statut: (partenaire.toJSON() as any).statut })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await partenaire.update({ statut: 'rejetee', motif_rejet })
            return Responder(res, HttpStatusCode.Ok, partenaire)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Validation d'une demande - avec création de compte (PIN + SMS) SI un
     * téléphone est disponible, sinon simple passage à 'active' sans
     * compte (voir "si applicable" dans la consigne). Mêmes mécaniques que
     * controller.banks.ts creerCompte().
     */
    validerEtCreerCompte: async (req: Request, res: Response) => {
        const { idpartenaire } = req.params as any
        const { nom, postnom } = req.body as any
        try {
            const partenaire = await Partenaires.findOne({ where: { id: parseInt(idpartenaire) } })
            if (!(partenaire instanceof Partenaires)) return Responder(res, HttpStatusCode.NotFound, "Partenaire introuvable.")
            const { statut, phone, email, nom: nomPartenaire, id_responsable } = partenaire.toJSON() as any
            if (statut === 'rejetee') return Responder(res, HttpStatusCode.NotAcceptable, "Cette demande a été rejetée, impossible de créer un compte.")
            if (id_responsable) {
                await partenaire.update({ statut: 'active', motif_rejet: null })
                return Responder(res, HttpStatusCode.Ok, { message: "Partenaire déjà pourvu d'un compte, statut mis à jour.", partenaire })
            }
            if (!phone) {
                await partenaire.update({ statut: 'active', motif_rejet: null })
                return Responder(res, HttpStatusCode.Ok, { message: "Partenaire validé sans compte de connexion (aucun téléphone fourni).", partenaire })
            }

            const pin = randomLongNumber({ length: 6 })
            const pwd = await hashPWD({ plaintext: pin })
            const user = await Users.create({
                uuid: uuidv4(),
                nom: nom || nomPartenaire,
                postnom: postnom || '---',
                phone: fillphone({ phone }),
                email,
                password: pwd,
                isvalidated: 1,
            })
            await Services.addRoleToUser({
                inputs: { idroles: [ROLE_PARTENAIRE], iduser: (user as any).id },
                transaction: undefined as any,
                cb: () => { },
            })
            await partenaire.update({ id_responsable: (user as any).id, statut: 'active', motif_rejet: null })

            Services.onSendSMS({
                is_flash: false,
                to: phone,
                content: construireMessageCompteCree({ identifiant: fillphone({ phone }), pin, nom: nomPartenaire }),
            }).then(() => { }).catch((err: any) => { log(err) })

            return Responder(res, HttpStatusCode.Ok, { message: `Compte créé, PIN envoyé par SMS au ${phone}.`, partenaire })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    activerDesactiver: async (req: Request, res: Response) => {
        const { idpartenaire } = req.params as any
        try {
            const partenaire = await Partenaires.findOne({ where: { id: parseInt(idpartenaire) } })
            if (!(partenaire instanceof Partenaires)) return Responder(res, HttpStatusCode.NotFound, "Partenaire introuvable.")
            const { statut } = partenaire.toJSON() as any
            if (statut !== 'active' && statut !== 'inactive') {
                return Responder(res, HttpStatusCode.NotAcceptable, "Seul un partenaire actif ou inactif peut changer de statut ici.")
            }
            await partenaire.update({ statut: statut === 'active' ? 'inactive' : 'active' })
            return Responder(res, HttpStatusCode.Ok, partenaire)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
