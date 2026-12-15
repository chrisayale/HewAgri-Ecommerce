import { normaliserMotifsGaranties, MOTIFS_CREDIT, GARANTIES_CREDIT } from "../__helpers/helper.creditmotifs";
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
import { determinerTypeCredit, resoudreCooperativeCible, validerDemandeCredit, normaliserBanquesCibles, estVisiblePourBanque } from "../__helpers/helper.creditrequest";
import { calculerDSCRBancable } from "../__helpers/helper.cashflowbancable";

export const __controllersCredits = {
    list: async (req: Request, res: Response) => {
        try {

            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            // SECURITY : cette route n'avait AUCUNE isolation - tout
            // utilisateur authentifié (même rôle 3/4) voyait les demandes de
            // crédit (montants, motifs) de TOUTES les coopératives.
            // cooperativeIsolation.listFilter (voir routes.credits.ts) injecte
            // req.cooperativeFilter = {id_cooperative} pour un non-super_admin.
            const where = req.cooperativeFilter ? { id_cooperative: req.cooperativeFilter.id_cooperative } : {};

            Credits.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where,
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

            // SECURITY : même correctif d'isolation que list() ci-dessus.
            const where: any = { status };
            if (req.cooperativeFilter) where.id_cooperative = req.cooperativeFilter.id_cooperative;

            Credits.findAndCountAll({
                where,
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
                        attributes: { exclude: ['password', 'pin_hash'] },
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
    /** Référentiel des motifs et garanties (formulaires POS / admin). */
    referentielMotifsGaranties: async (req: Request, res: Response) => {
        return Responder(res, HttpStatusCode.Ok, { motifs: MOTIFS_CREDIT, garanties: GARANTIES_CREDIT })
    },

    add: async (req: Request, res: Response,) => {
        const { id_member, montant, currency, motif, periode_remboursement, type_credit, campagne, annee, banques_cibles } = req.body;
        if (!montant || !currency || !periode_remboursement) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !montant || !currency || !motif || !periode_remboursement")

        // Motifs (multi-sélection + « autre ») et garanties proposées - voir
        // helper.creditmotifs.ts. `motif` (texte) reste rempli : c'est l'objet
        // du dossier de crédit et ce que lisent les écrans existants.
        const decisionMotifs = normaliserMotifsGaranties(req.body)
        if (!decisionMotifs.valide) return Responder(res, HttpStatusCode.NotAcceptable, decisionMotifs.motif_rejet)

        // Ciblage bancaire de l'alerte (voir helper.creditrequest.ts) :
        // null = toutes les banques partenaires (défaut), sinon uniquement
        // celles choisies - vérifiées actives avant d'accepter la demande.
        const decisionCiblage = normaliserBanquesCibles({ banques_cibles })
        if (!decisionCiblage.valide) return Responder(res, HttpStatusCode.NotAcceptable, decisionCiblage.motif_rejet)
        if (decisionCiblage.banques_cibles) {
            const banquesActives = await Banks.findAll({ where: { id: decisionCiblage.banques_cibles, statut: 'active' }, attributes: ['id'] })
            if (banquesActives.length !== decisionCiblage.banques_cibles.length) {
                return Responder(res, HttpStatusCode.NotAcceptable, "Une ou plusieurs banques sélectionnées sont introuvables ou inactives.")
            }
        }

        const { currentuser } = req as any;
        const isSuperAdmin = (currentuser?.roles || []).includes(1);
        const decisionCoop = resoudreCooperativeCible({
            callerIdCooperative: currentuser?.id_cooperative,
            bodyIdCooperative: req.body.id_cooperative ? parseInt(req.body.id_cooperative) : undefined,
            isSuperAdmin,
        })
        if (!decisionCoop.autorise) return Responder(res, HttpStatusCode.Forbidden, decisionCoop.motif_rejet)
        const id_cooperative = decisionCoop.id_cooperative as number

        const validation = validerDemandeCredit({ montant: parseFloat(montant), periode_remboursement: parseInt(periode_remboursement) })
        if (!validation.valide) return Responder(res, HttpStatusCode.NotAcceptable, validation.motif_rejet)

        // Détermine 'cooperative' vs 'member' de façon cohérente (voir
        // helper.creditrequest.ts), puis vérifie - pour une demande MEMBRE -
        // que ce membre appartient bien à la coopérative ACTIVE de
        // l'appelant (principale ou secondaire, multi-appartenance comprise)
        // AVANT toute création, pour ne jamais créer un crédit sur un membre
        // d'une autre coopérative.
        const { type_credit: creditType, id_membre_final: finalIdMember } = determinerTypeCredit({ id_member, type_credit })
        if (finalIdMember) {
            const adhesion = await Hasmembers.findOne({ where: { TblEcomUserId: finalIdMember, TblEcomCooperativeId: id_cooperative } })
            if (!adhesion) return Responder(res, HttpStatusCode.Forbidden, "Ce membre n'appartient pas à votre coopérative.")
        }

        const _ = date()
        try {
            // Instantané Cash Flow BANCABLE/DSCR AU MOMENT de la demande (voir
            // helper.cashflowbancable.ts - DISTINCT du Cash Flow "Agricole &
            // Coopératif" général) - traçabilité/antifraude : la banque
            // pourra comparer cette situation déclarée à la situation
            // actualisée (controller.banks.ts scanQr()). Un échec de calcul
            // ne bloque jamais la demande (snapshot simplement absent).
            const montantDemande = parseFloat(montant)
            const periodeRemboursementMois = parseInt(periode_remboursement)
            let cashflow_snapshot: string | undefined
            let dscr_snapshot: number | undefined
            try {
                const cashflow = finalIdMember
                    ? await Services.calculerCashFlowBancableActuelMembre({ id_membre: finalIdMember })
                    : await Services.calculerCashFlowBancableActuelCooperative({ id_cooperative })
                cashflow_snapshot = JSON.stringify(cashflow)
                dscr_snapshot = calculerDSCRBancable({
                    cash_flow_net_moyen_par_saison: cashflow.cash_flow_net_moyen_par_saison_cdf,
                    montant_credit_demande: montantDemande,
                    periode_remboursement_mois: periodeRemboursementMois,
                }).dscr
            } catch (err) {
                log("Erreur lors du calcul du snapshot cash flow ==> ", err)
            }

            Credits.create({
                id_cooperative,
                montant: montantDemande,
                currency: String(currency).toUpperCase(),
                motif: decisionMotifs.motifs.length ? decisionMotifs.motif_texte : capitalizeWords({ text: decisionMotifs.motif_texte }),
                motifs: decisionMotifs.motifs.length ? decisionMotifs.motifs : null,
                motif_autre: decisionMotifs.motif_autre,
                a_garantie: decisionMotifs.a_garantie,
                garanties: decisionMotifs.a_garantie ? decisionMotifs.garanties : null,
                id_user: finalIdMember ?? undefined,
                type_credit: creditType,
                periode_remboursement: parseInt(periode_remboursement),
                campagne: campagne || undefined,
                annee: annee ? parseInt(annee) : new Date().getFullYear(),
                banques_cibles: decisionCiblage.banques_cibles,
                status: 0,
                createdat: _ as any,
                created_at: _ as any,
                cashflow_snapshot,
                dscr_snapshot,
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
     * Liste des demandes de crédit pour l'espace banque (toutes coopératives
     * confondues - une banque n'est jamais scopée à UNE coopérative, voir
     * validate()/changestatus() ci-dessus qui suivent la même logique).
     * Autorisation : résolution directe de la banque via id_responsable
     * (currentuser.__id), pas de middleware d'isolation partagé avec les
     * routes coop-scopées (/credits/list, /credits/bystatus/:status).
     * ?status= optionnel (0 en attente, 1 validé, 2 en examen, 3 rejeté).
     */
    listPourBanque: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        const { status } = req.query as any
        try {
            const bank = await Banks.findOne({ where: { id_responsable: currentuser?.__id } })
            if (!(bank instanceof Banks)) return Responder(res, HttpStatusCode.Forbidden, "Aucune banque associée à votre compte.")
            const { id: id_bank } = bank.toJSON() as any

            Credits.belongsTo(Users, { foreignKey: "id_user" })
            Credits.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Credits.belongsTo(Banks, { foreignKey: "validated_by_bank" })

            const where: any = {}
            if (status !== undefined) where.status = parseInt(status)

            const list = await Credits.findAll({
                order: [['id', 'DESC']],
                where,
                include: [
                    { model: Cooperatives, required: false },
                    { model: Banks, required: false, attributes: ['id', 'bank', 'email', 'phone'] },
                    { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'phone', 'email', 'sexe'] }
                ]
            })

            // Visibilité : une banque ne voit que les demandes qui lui sont
            // adressées (toutes les banques, ou explicitement ciblée) - voir
            // helper.creditrequest.ts estVisiblePourBanque(). Le super_admin
            // garde la vue complète via /credits/list (jamais filtré ici).
            const visibles = list
                .map(c => c.toJSON() as any)
                .filter(c => estVisiblePourBanque({ banques_cibles: c.banques_cibles, id_bank }))

            return Responder(res, HttpStatusCode.Ok, { count: visibles.length, rows: visibles })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Dashboard/statistiques de l'espace banque : compteurs par statut et
     * montants cumulés par devise (CDF/USD), pour les alertes (en attente)
     * et le suivi global. Mêmes règles d'autorisation que listPourBanque().
     */
    dashboardBanque: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const bank = await Banks.findOne({ where: { id_responsable: currentuser?.__id } })
            if (!(bank instanceof Banks)) return Responder(res, HttpStatusCode.Forbidden, "Aucune banque associée à votre compte.")
            const { id: id_bank } = bank.toJSON() as any

            const tousRows = await Credits.findAll({ where: {}, attributes: ['id', 'status', 'montant', 'currency', 'banques_cibles'] })
            const tous = tousRows
                .map(c => c.toJSON() as any)
                .filter(c => estVisiblePourBanque({ banques_cibles: c.banques_cibles, id_bank }))
            const parStatut = { en_attente: 0, validees: 0, en_examen: 0, rejetees: 0 }
            const montants: Record<string, number> = { CDF: 0, USD: 0 }

            for (const { status, montant, currency } of tous) {
                if (status === 0) parStatut.en_attente++
                else if (status === 1) { parStatut.validees++; montants[currency === 'USD' ? 'USD' : 'CDF'] += parseFloat(montant) || 0 }
                else if (status === 2) parStatut.en_examen++
                else if (status === 3) parStatut.rejetees++
            }

            return Responder(res, HttpStatusCode.Ok, {
                total: tous.length,
                par_statut: parStatut,
                montants_valides: montants,
            })
        } catch (error) {
            log(error)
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