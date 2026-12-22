import { Commandes } from "../__models/model.commandes";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { NextFunction, Request, Response } from "express";
import { Produits } from "../__models/model.produits";
import { Typelivraisons } from "../__models/model.typelivraison";
import { Sequelize } from "sequelize";
import { log } from "console";
import { Unites } from "../__models/model.unitemesures";
import { Users } from "../__models/model.users";
import { groupedDataByColumn } from "../__helpers/helper.all";
import { Codelivraisons } from "../__models/model.codelivraison";
import { randomLongNumber } from "../__helpers/helper.random";
import { Services } from "../__services/serives.all";
import { CommandesLots } from "../__models/model.commandeslots";
import { attribuerVentesMembre } from "../__helpers/helper.ventesmembre";
import dotenv from 'dotenv';

dotenv.config()

export const __controllerCommandes = {

    /**
     * Suivi de commande PUBLIC par référence de transaction (voir
     * middleware.cookies.ts exludedRoutes) - utilisé aussi bien par un
     * client connecté que par un client INVITÉ (pas de compte), la
     * référence elle-même faisant office de clé d'accès. `currentuser` est
     * donc volontairement absent ici : jamais utilisé pour filtrer.
     * `required: false` sur Users (pas `true`) car une commande invité n'a
     * aucune ligne Users associée (createdby NULL) - un INNER JOIN
     * l'exclurait sinon silencieusement des résultats.
     */
    listcommandebytransaction: async (req: Request, res: Response) => {

        const { idtransaction } = req.params
        try {

            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })

            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state', 'description', 'shipped_to'],
                include: [
                    {
                        model: Produits,
                        required: false,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['id', 'type']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    transaction: idtransaction,
                    // createdby: __id
                }
            })
                .then(commandes => {
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listcommandebycooperative: async (req: Request, res: Response) => {
        const { idcooperative } = req.params
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })

            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'shipped_to', 'description', 'createdAt', 'state',
                    'montant_commission_cooperative', 'montant_commission_kivugreen', 'montant_net_producteur', 'montant_net_cooperative', 'frais_transfert_total'],
                include: [
                    {
                        model: Produits,
                        required: false,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: false,
                        attributes: ['id', 'type']
                    },
                    {
                        model: Unites,
                        required: false,
                        attributes: ['id', 'unity']
                    },
                    {
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    id_cooperative: idcooperative
                }
            })
                .then(commandes => {
                    const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Ventes attribuées à un producteur : lignes de commande servies depuis
     * SES lots de livraison (traçabilité __tbl_ecom_commandeslots, écrite à la
     * sortie de stock FIFO/FEFO). Montants au prorata - helper.ventesmembre.ts.
     * Accès : cooperativeIsolation.financialMemberAccess('id_membre').
     */
    ventesbymember: async (req: Request, res: Response) => {
        const { currentuser } = req as any;
        const id_membre = parseInt((req.params as any).id_membre)
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_membre.")
        try {
            const where: any = { id_membre }
            // Multi-appartenance : uniquement les ventes de la coopérative active (sauf super_admin).
            if (!(currentuser?.roles || []).includes(1) && currentuser?.id_cooperative) where.id_cooperative = currentuser.id_cooperative

            const lots = await CommandesLots.findAll({ where, order: [['id', 'DESC']] })
            const idsCommandes = [...new Set(lots.map(l => (l.toJSON() as any).id_commande))]

            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            const commandes = idsCommandes.length ? await Commandes.findAll({
                where: { id: idsCommandes },
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'createdAt', 'state',
                    'montant_commission_cooperative', 'montant_commission_kivugreen', 'montant_net_producteur'],
                include: [
                    { model: Produits, required: false, attributes: ['id', 'produit', 'image'] },
                    { model: Typelivraisons, required: false, attributes: ['id', 'type', 'lieux'] },
                    { model: Unites, required: false, attributes: ['id', 'unity'] },
                    { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'phone'] },
                ],
            }) : []
            const parId = new Map(commandes.map(c => [(c.toJSON() as any).id, c.toJSON() as any]))

            const { ventes, synthese } = attribuerVentesMembre(lots.map(l => {
                const d = l.toJSON() as any
                return { id_commande: d.id_commande, qte: d.qte, commande: parId.get(d.id_commande) }
            }).filter(l => l.commande))

            // Date à partir de laquelle la traçabilité existe pour cette coopérative :
            // les ventes antérieures ne sont pas attribuables (jamais estimées).
            const premiere = await CommandesLots.findOne({
                where: where.id_cooperative ? { id_cooperative: where.id_cooperative } : {},
                order: [['id', 'ASC']], attributes: ['createdAt'],
            })
            return Responder(res, HttpStatusCode.Ok, {
                count: ventes.length,
                rows: ventes,
                synthese,
                tracabilite_depuis: premiere ? (premiere.toJSON() as any).createdAt : null,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    listcommandebycooperativeandstate: async (req: Request, res: Response) => {
        const { currentuser } = req as any;
        const { idcooperative: idtransaction, state } = req.params
        const { __id, roles, uuid } = currentuser;
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })

            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                // Montants financiers (commissions, net) : route réservée à SA coopérative
                // (cooperativeIsolation.ownCooperativeParam dans routes.commandes.ts).
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state',
                    'montant_commission_cooperative', 'montant_commission_kivugreen', 'montant_net_producteur', 'montant_net_cooperative', 'frais_transfert_total'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['id', 'type']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    state: parseInt(state),
                    id_cooperative: idtransaction
                }
            })
                .then(commandes => {
                    const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes, groupes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listtransaction: async (req: Request, res: Response) => {
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        try {
            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: [
                    [Sequelize.fn('LEFT', Sequelize.col('transaction'), 30), 'transaction'],
                ],
                group: ['transaction'],
                where: {
                    createdby: __id
                }
            })
                .then(commandes => {
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    list: async (req: Request, res: Response) => {
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        // Une commande sans type de livraison reste listée.
                        model: Typelivraisons,
                        required: false,
                        attributes: ['id', 'type', 'description', 'lieux']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        // Une commande sans client rattaché reste listée.
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {}
            })
                .then(commandes => {
                    const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes, groupes: {} })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyowner: async (req: Request, res: Response) => {
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        log(__id)
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['id', 'type', 'description', 'lieux']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    createdby: __id
                }
            })
                .then(commandes => {
                    // const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes, groupes: [] })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbystate: async (req: Request, res: Response) => {
        const { status } = req.params;
        if (!status) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least status in the request !")
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        // Une commande sans type de livraison reste listée.
                        model: Typelivraisons,
                        required: false,
                        attributes: ['id', 'type', 'description', 'lieux']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        // Une commande sans client rattaché reste listée.
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    state: parseInt(status)
                }
            })
                .then(commandes => {
                    const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes, groupes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbystateanddeliver: async (req: Request, res: Response) => {
        const { status } = req.params;
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        if (!status) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least status in the request !")
        log("=================> ", __id, status)
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.belongsTo(Unites, { foreignKey: "id_unity" })
            Commandes.belongsTo(Users, { foreignKey: "createdby" })
            Commandes.findAll({
                order: [
                    ['id', 'DESC']
                ],
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'prix_unit', 'currency', 'payament_phone', 'createdAt', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['id', 'type', 'description', 'lieux']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    updatedby: __id,
                    state: parseInt(status)
                }
            })
                .then(commandes => {
                    const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                    return Responder(res, HttpStatusCode.Ok, { count: commandes.length, rows: commandes, groupes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    beforevalidation: async (req: Request, res: Response, next: NextFunction) => {
        const { id_transaction, id_livreur, id_customer } = req.body
        if (!id_transaction || !id_livreur) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !code_livraison || !id_transaction || !id_livreur")
        // log(req.body)
        try {
            const code_livraison = randomLongNumber({ length: 6 })
            const customer = await Users.findOne({ where: { id: id_customer } })
            const commandes = await Commandes.findAll({ where: { transaction: id_transaction, state: 2 } })
            if (customer instanceof Users) {
                if (commandes.length > 0) {
                    const { phone, nom, postnom, email } = customer.toJSON() as any
                    log(commandes.length)
                    Codelivraisons.findOrCreate({
                        defaults: {
                            code_livraison,
                            id_transaction,
                            description: JSON.stringify(req.body),
                            id_customer,
                            id_livreur
                        },
                        where: {
                            id_transaction
                        }
                    })
                        .then(([cd, isnew]) => {
                            if (cd instanceof Codelivraisons) {
                                if (!isnew) {
                                    cd.update({
                                        code_livraison
                                    })
                                }
                                Services.onSendSMS({
                                    to: phone,
                                    is_flash: false,
                                    content: `KG-${code_livraison} \nBonjour ${nom} ceci est votre de confirmation de livraison, ne le partagez qu'avec votre livreur !`
                                })
                                    .then(_ => { })
                                    .catch(_ => { })
                                return Responder(res, HttpStatusCode.Ok, cd)
                            } else {
                                return Responder(res, HttpStatusCode.NotAcceptable, cd)
                            }
                        })
                        .catch(err => {
                            return Responder(res, HttpStatusCode.InternalServerError, err)
                        })
                } else {
                    return Responder(res, HttpStatusCode.NotFound, "This request must have at least ::Commandes")
                }
            } else {
                return Responder(res, HttpStatusCode.NotFound, "This request must have at least ::Customer")
            }
        } catch (error) {
            log(error, id_customer, id_livreur, id_transaction)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    validate: async (req: Request, res: Response) => {
        const { idcommande } = req.params;

        // log(req.body)

        if (!idcommande) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least idcommande in the request !")
        const { id_transaction, id_livreur, code_livraison, id_customer } = req.body;
        if (!id_transaction || !id_livreur || !code_livraison || !id_customer) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_transaction || !id_livreur || !code_livraison")

        const customer = await Users.findOne({ where: { id: id_customer } })

        const cmd = await Commandes.findAll({
            where: {
                transaction: (id_transaction),
                state: 2
            }
        })
        try {
            if (cmd.length > 0 && customer instanceof Users) {
                const customerData = customer.toJSON();
                const phone: string = customerData.phone || '';
                const nom: string = customerData.nom || '';
                const postnom: string = customerData.postnom || '';
                const prenom: string = customerData.prenom || '';
                const email: string = customerData.email || '';
                Codelivraisons.findOne({
                    where: {
                        id_transaction,
                    }
                })
                    .then(cd => {
                        if (cd instanceof Codelivraisons) {
                            for (let index = 0; index < cmd.length; index++) {
                                const cm = cmd[index];
                                cm.update({
                                    state: 4// ie. done
                                })
                            }
                            Services.onSendSMS({
                                to: phone,
                                is_flash: false,
                                content: `Bonjour ${nom}, votre commande ${id_transaction} a été validé, merci pour votre confiance `
                            })
                                .then(_ => { })
                                .catch(_ => { })
                            return Responder(res, HttpStatusCode.Ok, { ...cmd, ...customer })
                        } else {
                            return Responder(res, HttpStatusCode.BadRequest, cd)
                        }
                    })
                    .catch(err => {
                        return Responder(res, HttpStatusCode.InternalServerError, err)
                    })
            } else {
                return Responder(res, HttpStatusCode.NotFound, cmd)
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    changestate: async (req: Request, res: Response) => {
        const { idcommande: transaction } = req.params;
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        if (!transaction) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least idcommande in the request !")
        try {
            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
            Commandes.findAll({
                include: [
                    {
                        model: Produits,
                        required: false,
                    },
                    {
                        model: Produits,
                        required: false,
                    }
                ],
                where: {
                    transaction,
                    state: 3, // 3: livrable, payed and can be livrable
                }
            })
                .then(commandes => {
                    if (commandes && commandes.length > 0) {
                        Commandes.update({
                            state: 2,
                            updatedby: __id
                        }, {
                            where: {
                                transaction
                            }
                        })
                        return Responder(res, HttpStatusCode.Ok, commandes)
                    } else {
                        return Responder(res, HttpStatusCode.BadRequest, {})
                    }
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}