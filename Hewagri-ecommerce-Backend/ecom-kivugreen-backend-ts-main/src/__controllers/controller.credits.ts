import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models";
import { Cooperatives } from "../__models/model.cooperatives";
import { Credits } from "../__models/model.credits";
import { Request, Response } from "express";
import { capitalizeWords, returnStateCredit } from "../__helpers/helper.all";
import { addMonths, date, daysBetween, now } from "../__helpers/helper.moment";
import { Services } from "../__services/serives.all";
import { fillphone } from "../__helpers/helper.fillphone";
import { Banks } from "../__models/model.banks";
import { Hasmembers } from "../__models/model.hasmembers";
import { mapCreditsAnterieurs } from "../__helpers/helper.dossierscredit";

export const __controllersCredits = {
    list: async (req: Request, res: Response) => {
        try {

            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {},
                include: [
                    {
                        model: Cooperatives,
                        required: false
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'phone', 'email', 'sexe']
                    }
                ]
            })
                .then((list) => {
                    return Responder(res, HttpStatusCode.Ok, { count: list.length, rows: list })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbystatus: async (req: Request, res: Response) => {
        const { status } = req.params
        if (!status) return Responder(res, HttpStatusCode.NoContent, "This request must have at least status")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAndCountAll({
                where: {
                    status
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: false
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbycooperative: async (req: Request, res: Response) => {
        const { id_cooperative:status } = req.params
        if (!status) return Responder(res, HttpStatusCode.NoContent, "This request must have at least status")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAndCountAll({
                where: {
                    id_cooperative: status
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: true
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyidcarduser: async (req: Request, res: Response) => {
        const { id_card:status } = req.params
        if (!status) return Responder(res, HttpStatusCode.NoContent, "This request must have at least status")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Users.hasOne(Hasmembers, {foreignKey: "TblEcomUserId"})

            Credits.findAndCountAll({
                subQuery: false,
                where: {
                    // id_user: status
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: false
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: true,
                        include: [
                            {
                                model: Hasmembers,
                                required: true,
                                attributes: ['id', 'carte', 'TblEcomUserId', 'date_expiration'],
                                where: {
                                    id: status
                                }
                            }
                        ]
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyuser: async (req: Request, res: Response) => {
        const { id_member } = req.params
        if (!id_member) return Responder(res, HttpStatusCode.NoContent, "This request must have at least id_member")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAndCountAll({
                where: {
                    id_user: id_member
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: false
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbycooperativeandbystatus: async (req: Request, res: Response) => {
        const { id_cooperative, status } = req.params
        if (!status || !id_cooperative) return Responder(res, HttpStatusCode.NoContent, "This request must have at least status id_cooperative")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAndCountAll({
                where: {
                    id_cooperative: id_cooperative,
                    status
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: true
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyuserandbystatus: async (req: Request, res: Response) => {
        const { id_member, status } = req.params
        if (!status || !id_member) return Responder(res, HttpStatusCode.NoContent, "This request must have at least status id_cooperative")
        try {
            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            Credits.findAndCountAll({
                where: {
                    id_user: id_member,
                    status
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Cooperatives,
                        required: false
                    },
                    {
                        model: Banks,
                        required: false,
                        attributes: ['id', 'bank', 'email', 'phone']
                    },
                    {
                        model: Users,
                        required: false
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    add: async (req: Request, res: Response,) => {
        const { id_cooperative, id_member, montant, currency, motif, periode_remboursement, type_credit } = req.body;
        if (!id_cooperative || !montant || !currency || !motif || !periode_remboursement) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_cooperative  || !montant || !currency || !motif || !periode_remboursement")

        // Determine credit type: 'cooperative' if no member specified, 'member' otherwise
        // For cooperative credit: id_member must be null, type_credit = 'cooperative'
        // For member credit: id_member is required, type_credit = 'member'
        const isCooperativeCredit = !id_member || type_credit === 'cooperative';
        const creditType = isCooperativeCredit ? 'cooperative' : 'member';
        const finalIdMember = isCooperativeCredit ? null : parseInt(id_member);

        const _ = date()
        try {
            Credits.create({
                id_cooperative: parseInt(id_cooperative),
                montant: parseFloat(montant),
                currency: String(currency).toUpperCase(),
                motif: capitalizeWords({ text: motif }),
                id_user: finalIdMember ?? undefined,
                type_credit: creditType,
                periode_remboursement: parseInt(periode_remboursement),
                status: 0,
                createdat: _ as any,
                created_at: _ as any
            })
                .then(async crd => {
                    if (crd instanceof Credits) {
                        if (id_member) {
                            const m = await Users.findOne({
                                where: {
                                    id: id_member
                                }
                            })
                            if (m instanceof Users) {
                                const { nom, postnom, prenom, phone, email } = m?.toJSON() as any
                                Services.onSendSMS({
                                    content: `Bonjour cher membre ${nom} ${postnom} nous avons reçu votre requête de démande de crédit pour un montant de ${montant}${currency}, une suite favorable vous sera envoyé après traitement de votre dossier`,
                                    is_flash: false,
                                    to: fillphone({ phone })
                                })
                                    .then(_ => { })
                                    .catch(_ => { })
                            }
                        }
                        return Responder(res, HttpStatusCode.Ok, crd)
                    } else return Responder(res, HttpStatusCode.Conflict, crd)
                })
                .catch(er => Responder(res, HttpStatusCode.InternalServerError, er))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response,) => {
        const { idcredit } = req.params
        if (!idcredit) return Responder(res, HttpStatusCode.NoContent, "This request must have at least idcredit")
        if (Object.keys(req.body).length <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least somes keys in body !")
        const b = req.body as any;
        delete b.status
        try {
            Credits.update({
                ...b
            }, {
                where: {
                    id: idcredit
                }
            })
                .then(crd => {
                    if (crd) return Responder(res, HttpStatusCode.Ok, crd)
                    else return Responder(res, HttpStatusCode.Conflict, crd)
                })
                .catch(er => Responder(res, HttpStatusCode.InternalServerError, er))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response,) => {
        const { idcredit } = req.params
        if (!idcredit) return Responder(res, HttpStatusCode.NoContent, "This request must have at least idcredit")
        try {
            Credits.destroy({
                where: {
                    id: idcredit
                }
            })
                .then(crd => {
                    if (crd !== 0) return Responder(res, HttpStatusCode.Ok, `Item with id:::${idcredit} was successfuly deleted !`)
                    else return Responder(res, HttpStatusCode.NotFound, `Item with id:::${idcredit} not found !`)
                })
                .catch(er => Responder(res, HttpStatusCode.InternalServerError, er))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    validate: async (req: Request, res: Response,) => {
        const { id_credit } = req.params as any;
        const { state } = req.body as any
        if (!id_credit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_credit !")
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        try {
            const bank = await Banks.findOne({
                where: {
                    id_responsable: __id
                }
            })
            if (bank instanceof Banks) {
                const { id, id_responsable } = bank
                Credits.belongsTo(Users, { foreignKey: "id_user" })
                Credits.findOne({
                    include: [
                        {
                            model: Users,
                            attributes: ['id', 'phone', 'email', 'nom', 'postnom'],
                            required: false,
                        }
                    ],
                    where: {
                        id: id_credit
                    }
                })
                    .then(credit => {
                        if (credit instanceof Credits) {
                            const { status, __tbl_ecom_user, montant, currency, motif, periode_remboursement } = credit.toJSON() as any
                            // log(credit.toJSON())
                            if (status === 1) {
                                return Responder(res, HttpStatusCode.BadRequest, "The credit already validated !")
                            } else {
                                const maj: any = { status: state, validated_by_bank: id }
                                // Initialise le suivi de remboursement à la validation :
                                // c'est le seul moment où l'échéance peut être calculée
                                // (periode_remboursement + date de validation réelle).
                                if (parseInt(state) === 1) {
                                    const dateValidation = new Date()
                                    maj.date_validation = dateValidation
                                    maj.date_echeance = addMonths({ date: dateValidation, months: periode_remboursement })
                                    maj.statut_remboursement = 'en_cours'
                                }
                                credit.update(maj)
                                    .then(__ => {
                                        const { phone, nom, postnom, email } = __tbl_ecom_user as any
                                        Services.onSendSMS({
                                            is_flash: false,
                                            to: phone,
                                            content: `Bonjour ${nom} ${postnom}, votre démande de crédit de ${montant}${currency} pour motif de ${motif} son état en maintenant ${returnStateCredit({ state })}; les autres informations vous seront transmises dans un bref délais`
                                        })
                                            .then(_ => { })
                                            .catch(err => { })
                                        return Responder(res, HttpStatusCode.Ok, credit)
                                    })
                                    .catch(err => {
                                        return Responder(res, HttpStatusCode.BadGateway, err)
                                    })
                            }
                        } else {
                            return Responder(res, HttpStatusCode.NotFound, credit)
                        }
                    })
                    .catch(err => {
                        return Responder(res, HttpStatusCode.InternalServerError, err)
                    })
            } else {
                return Responder(res, HttpStatusCode.NotFound, "Informations about bank not found !")
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    changestatus: async (req: Request, res: Response,) => {
        const { id_credit } = req.params as any;
        const { state } = req.body as any
        if (!id_credit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_credit !")
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        try {
            const bank = await Banks.findOne({
                where: {
                    id_responsable: __id
                }
            })
            if (bank instanceof Banks) {
                const { id, id_responsable } = bank
                Credits.belongsTo(Users, { foreignKey: "id_user" })
                Credits.findOne({
                    include: [
                        {
                            model: Users,
                            attributes: ['id', 'phone', 'email', 'nom', 'postnom'],
                            required: false,
                        }
                    ],
                    where: {
                        id: id_credit
                    }
                })
                    .then(credit => {
                        if (credit instanceof Credits) {
                            const { status, __tbl_ecom_user, montant, currency, motif, periode_remboursement } = credit.toJSON() as any
                            const maj: any = { status: state, validated_by_bank: id }
                            if (parseInt(state) === 1 && status !== 1) {
                                const dateValidation = new Date()
                                maj.date_validation = dateValidation
                                maj.date_echeance = addMonths({ date: dateValidation, months: periode_remboursement })
                                maj.statut_remboursement = 'en_cours'
                            }
                            credit.update(maj)
                                .then(__ => {
                                    const { phone, nom, postnom, email } = __tbl_ecom_user as any
                                    Services.onSendSMS({
                                        is_flash: false,
                                        to: phone,
                                        content: `Bonjour ${nom} ${postnom}, votre démande de crédit de ${montant}${currency} pour motif de ${motif} a changé de statut, son statut est ${returnStateCredit({ state })}; les autres informations vous seront transmises dans un bref délais`
                                    })
                                        .then(_ => { })
                                        .catch(err => { })
                                    return Responder(res, HttpStatusCode.Ok, credit)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.BadGateway, err)
                                })
                        } else {
                            return Responder(res, HttpStatusCode.NotFound, credit)
                        }
                    })
                    .catch(err => {
                        return Responder(res, HttpStatusCode.InternalServerError, err)
                    })
            } else {
                return Responder(res, HttpStatusCode.NotFound, "Informations about bank not found !")
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Déclare l'état de remboursement d'un crédit déjà validé (solde / en
     * cours / défaut), distinct du statut d'approbation géré par validate()
     * et changestatus(). Autorisation : la banque responsable suit les
     * crédits 'cooperative' ; la coopérative (rôles super_admin/admin/
     * manager, même coopérative) suit les crédits 'member'. super_admin
     * passe toujours.
     */
    updateRemboursement: async (req: Request, res: Response) => {
        const { idcredit } = req.params as any
        const { statut_remboursement, retard_max_jours, date_remboursement_effectif } = req.body as any
        const STATUTS = ['en_cours', 'solde', 'defaut']
        if (!idcredit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idcredit !")
        if (!statut_remboursement || !STATUTS.includes(statut_remboursement)) {
            return Responder(res, HttpStatusCode.NotAcceptable, `statut_remboursement doit valoir : ${STATUTS.join(', ')}`)
        }
        const { currentuser } = req as any
        const callerRoles: number[] = currentuser?.roles || []
        try {
            const credit = await Credits.findOne({ where: { id: idcredit } })
            if (!(credit instanceof Credits)) {
                return Responder(res, HttpStatusCode.NotFound, `Credit with id:::${idcredit} not found !`)
            }
            const { type_credit, status, id_cooperative, retard_max_jours: retardActuel } = credit.toJSON() as any
            if (status !== 1) {
                return Responder(res, HttpStatusCode.Conflict, "Ce crédit n'est pas encore validé : son remboursement ne peut pas être suivi.")
            }

            if (!callerRoles.includes(1)) {
                if (type_credit === 'cooperative') {
                    const bank = await Banks.findOne({ where: { id_responsable: currentuser.__id } })
                    if (!(bank instanceof Banks)) {
                        return Responder(res, HttpStatusCode.Forbidden, "Seule la banque responsable ou un super-administrateur peut suivre le remboursement d'un crédit coopérative.")
                    }
                } else {
                    const estGestionnaireCoop = callerRoles.some(r => [1, 2, 3].includes(r)) && currentuser.id_cooperative === id_cooperative
                    if (!estGestionnaireCoop) {
                        return Responder(res, HttpStatusCode.Forbidden, "Seul un responsable de cette coopérative (ou un super-administrateur) peut suivre le remboursement d'un crédit membre.")
                    }
                }
            }

            const maj: any = { statut_remboursement }
            if (retard_max_jours !== undefined) {
                // Monotone : "retard MAX observé", ne redescend jamais.
                maj.retard_max_jours = Math.max(parseInt(retard_max_jours) || 0, retardActuel || 0)
            }
            if (statut_remboursement === 'solde') {
                maj.date_remboursement_effectif = date_remboursement_effectif ? new Date(date_remboursement_effectif) : new Date()
            } else if (date_remboursement_effectif) {
                maj.date_remboursement_effectif = new Date(date_remboursement_effectif)
            }

            await credit.update(maj)
            return Responder(res, HttpStatusCode.Ok, credit)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Mapping DB -> dossier de crédit kivugreen_rapport_credit : projette
     * les crédits d'un membre dans le format `credits_anterieurs` attendu
     * (voir helper.dossierscredit.ts). Ne couvre QUE ce bloc du dossier -
     * saisons/ventes, garanties, engagements et pièces restent à assembler
     * séparément (données non automatisables ou pas encore disponibles,
     * voir le rapport de préparation bancaire).
     */
    dossierCreditsAnterieursMembre: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_membre !")
        try {
            const credits = await Credits.findAll({
                where: { id_user: id_membre },
                order: [['id', 'ASC']]
            })
            const credits_anterieurs = mapCreditsAnterieurs(credits.map(c => c.toJSON() as any))
            return Responder(res, HttpStatusCode.Ok, { credits_anterieurs })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Même mapping, côté coopérative : seuls les crédits type_credit=
     * 'cooperative' comptent comme historique de remboursement DE LA
     * coopérative elle-même (les crédits 'member' sont l'historique de
     * CE membre, pas de la coopérative).
     */
    dossierCreditsAnterieursCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        try {
            const credits = await Credits.findAll({
                where: { id_cooperative, type_credit: 'cooperative' },
                order: [['id', 'ASC']]
            })
            const credits_anterieurs = mapCreditsAnterieurs(credits.map(c => c.toJSON() as any))
            return Responder(res, HttpStatusCode.Ok, { credits_anterieurs })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}