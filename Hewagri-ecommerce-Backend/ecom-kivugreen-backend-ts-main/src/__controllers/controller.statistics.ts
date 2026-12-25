import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models/model.users";
import { Hasroles } from "../__models/model.hasroles";
import { Roles } from "../__models/model.roles";
import { NextFunction, Request, Response } from "express";
import { Cooperatives } from "../__models/model.cooperatives";
import { Banks } from "../__models/model.banks";
import { Produits } from "../__models/model.produits";
import { Commandes } from "../__models/model.commandes";
import { __endOfTheDayWithDate, unixToDate } from "../__helpers/helper.moment";
import { calcPriceAsSomme, groupArrayElementByColumn, groupedDataByColumn } from "../__helpers/helper.all";
import { Typelivraisons } from "../__models/model.typelivraison";
import { Unites } from "../__models/model.unitemesures";
import { log } from "console";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Categories } from "../__models/model.categories";
import { statusCommandes } from "../__enums/enum.statecommande";
import { Configs } from "../__models/model.configs";
import { Hasmembers } from "../__models/model.hasmembers";
import { Credits } from "../__models/model.credits";
import { Transporteurs } from "../__models/model.transporteurs";
import { Annonceurs } from "../__models/model.annonces";
import { Semenciers } from "../__models/model.intrants";
import { ExpertsIA, TraitementsIA } from "../__models/model.hewagriai";
import { PreparationsCommande } from "../__models/model.preparationscommande";
import { MessagesContact } from "../__models/model.messagescontact";
import { DemandesAchat } from "../__models/model.demandesachat";
import { Newsletters } from "../__models/model.newsletters";
import { calculerPilotage } from "../__helpers/helper.pilotage";
import { calculerIndicateursCooperatives } from "../__helpers/helper.indicateurscooperatives";
import { Stocks } from "../__models/model.stocks";
import { Op } from "sequelize";

export const __controlerStatistics = {
    /**
     * Tableau de bord de pilotage (admin plateforme) : ventes, commandes,
     * clients, coopératives, production, crédits et tâches à traiter, sur 12
     * mois. Lecture seule ; calcul dans helper.pilotage.ts. Chaque source qui
     * échoue est remplacée par une liste vide plutôt que de bloquer la page.
     */
    pilotage: async (req: Request, res: Response) => {
        const sur = async <T>(p: Promise<T>, defaut: T): Promise<T> => { try { return await p } catch (e) { log('Pilotage, source ignorée ==> ', e); return defaut } }
        const brut = (r: any) => (r?.toJSON ? r.toJSON() : r)
        try {
            const unAn = new Date(Date.now() - 400 * 24 * 3600 * 1000)
            Users.belongsToMany(Roles, { through: Hasroles });
            Roles.belongsToMany(Users, { through: Hasroles });
            const [config, commandes, produits, cooperatives, clients, utilisateurs, membres, apports, unites, credits, transporteurs, preparations, messages, demandes, abonnes, annonceurs, expertsIA, traitementsIA, semenciers] = await Promise.all([
                sur(Configs.findOne({ attributes: ['taux_change'] }), null as any),
                sur(Commandes.findAll({ attributes: ['transaction', 'state', 'prix_total', 'currency', 'id_produit', 'id_cooperative', 'createdby', 'createdAt'] }), [] as any[]),
                sur(Produits.findAll({ attributes: ['id', 'produit'] }), [] as any[]),
                sur(Cooperatives.findAll({ attributes: ['id', 'cooperative', 'sigle', 'statut', 'isformel', 'createdAt'] }), [] as any[]),
                sur(Users.findAll({ attributes: ['id', 'createdAt'], include: [{ model: Roles, required: true, attributes: [], where: { id: 5 } }] }), [] as any[]),
                sur(Users.count(), 0),
                sur(Hasmembers.findAll({ attributes: ['createdAt'] }), [] as any[]),
                sur(Historiquesmembersstocks.findAll({ attributes: ['qte', 'TblEcomUnitesmesureId', 'createdAt'], where: { createdAt: { [Op.gte]: unAn } } as any }), [] as any[]),
                sur(Unites.findAll({ attributes: ['id', 'unity'] }), [] as any[]),
                sur(Credits.findAll({ attributes: ['status', 'statut_remboursement', 'montant', 'currency'] }), [] as any[]),
                sur(Transporteurs.findAll({ attributes: ['statut'] }), [] as any[]),
                sur(PreparationsCommande.count({ where: { statut_validation_preparation: 'en_attente' } }), 0),
                sur(MessagesContact.count({ where: { statut: 'nouveau' } }), 0),
                sur(DemandesAchat.count({ where: { statut: 'ouverte', date_limite: { [Op.gte]: new Date() } } as any }), 0),
                sur(Newsletters.count(), 0),
                sur(Annonceurs.count({ where: { statut: 'en_attente' } }), 0),
                sur(ExpertsIA.count({ where: { statut: 'en_attente' } }), 0),
                sur(TraitementsIA.count({ where: { statut: 'en_attente' } }), 0),
                sur(Semenciers.count({ where: { statut: 'en_attente' } }), 0),
            ])
            const unite = new Map((unites as any[]).map(brut).map((u: any) => [Number(u.id), u.unity]))
            const taux = Number(brut(config)?.taux_change) || 0
            return Responder(res, HttpStatusCode.Ok, calculerPilotage({
                maintenant: new Date(), taux,
                commandes: (commandes as any[]).map(brut),
                produits: (produits as any[]).map(brut),
                cooperatives: (cooperatives as any[]).map(brut),
                clients: (clients as any[]).map(brut),
                utilisateurs: utilisateurs as number,
                membres: (membres as any[]).map(brut),
                apports: (apports as any[]).map(brut).map((a: any) => ({ qte: a.qte, unite: unite.get(Number(a.TblEcomUnitesmesureId)) || null, createdAt: a.createdAt })),
                credits: (credits as any[]).map(brut),
                transporteurs: (transporteurs as any[]).map(brut),
                preparations_a_valider: preparations as number,
                messages_nouveaux: messages as number,
                demandes_ouvertes: demandes as number,
                abonnes_newsletter: abonnes as number,
                annonceurs_a_valider: annonceurs as number,
                semenciers_a_valider: semenciers as number,
                fiches_ia_a_valider: (expertsIA as number) + (traitementsIA as number),
            }))
        } catch (error) {
            log('Pilotage ==> ', error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le tableau de bord n'a pas pu être calculé.")
        }
    },
    indicateursCooperatives: async (req: Request, res: Response) => {
        const sur = async <T>(p: Promise<T>, defaut: T): Promise<T> => { try { return await p } catch (e) { log('Indicateurs coopératives, source ignorée ==> ', e); return defaut } }
        const brut = (r: any) => (r?.toJSON ? r.toJSON() : r)
        try {
            const [config, commandes, membres, apports, unites, stocks] = await Promise.all([
                sur(Configs.findOne({ attributes: ['taux_change'] }), null as any),
                sur(Commandes.findAll({ attributes: ['transaction', 'state', 'prix_total', 'currency', 'id_cooperative', 'createdby', 'createdAt'] }), [] as any[]),
                sur(Hasmembers.findAll({ attributes: ['TblEcomCooperativeId', 'createdAt'] }), [] as any[]),
                sur(Historiquesmembersstocks.findAll({ attributes: ['TblEcomCooperativeId', 'qte', 'TblEcomUnitesmesureId', 'createdAt'] }), [] as any[]),
                sur(Unites.findAll({ attributes: ['id', 'unity'] }), [] as any[]),
                sur(Stocks.findAll({ attributes: ['id_cooperative'] }), [] as any[]),
            ])
            const unite = new Map((unites as any[]).map(brut).map((u: any) => [Number(u.id), u.unity]))
            return Responder(res, HttpStatusCode.Ok, calculerIndicateursCooperatives({
                maintenant: new Date(),
                taux: Number(brut(config)?.taux_change) || 0,
                commandes: (commandes as any[]).map(brut),
                membres: (membres as any[]).map(brut),
                apports: (apports as any[]).map(brut).map((a: any) => ({ coop: a.TblEcomCooperativeId, qte: a.qte, unite: unite.get(Number(a.TblEcomUnitesmesureId)) || null, createdAt: a.createdAt })),
                stocks: (stocks as any[]).map(brut),
            }))
        } catch (error) {
            log('Indicateurs coopératives ==> ', error)
            return Responder(res, HttpStatusCode.InternalServerError, "Les indicateurs n'ont pas pu être calculés.")
        }
    },
    dashboard: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Users.belongsToMany(Roles, { through: Hasroles });
            Roles.belongsToMany(Users, { through: Hasroles });
            const __customers = await Users.findAll({
                include: [
                    {
                        model: Roles,
                        required: true,
                        where: {
                            id: 5 // means user who is ecom-user
                        }
                    }
                ],
                where: {

                }
            })
            const __users = await Users.findAll({
                where: {

                }
            })
            const __cooperatives = await Cooperatives.findAll({
                where: {}
            })
            const __banks = await Banks.findAll({
                where: {}
            })
            const __products = await Produits.findAll({
                where: {}
            })
            const __commandes = await Commandes.findAll({
                where: {

                }
            })

            const stats = {
                users: __users.length,
                customers: __customers.length,
                cooperatives: __cooperatives.length,
                banks: __banks.length,
                products: __products.length,
                commandes: __commandes.length
            }

            const __u = groupArrayElementByColumn({
                arr: __users?.map((m: any) => {
                    const { createdAt } = m.toJSON() as any;
                    return {
                        ...m,
                        createdAt: __endOfTheDayWithDate({ date: createdAt })
                    }
                }),
                columnName: 'createdAt',
                convertColumn: false
            })

            const __c = groupArrayElementByColumn({
                arr: __customers?.map((m: any) => {
                    const { createdAt } = m.toJSON() as any;
                    return {
                        ...m,
                        createdAt: __endOfTheDayWithDate({ date: createdAt })
                    }
                }),
                columnName: 'createdAt',
                convertColumn: false
            })
            // Array.from(__users).map(d => __endOfTheDayWithDate({ date: d['createdAt'] as any }))
            const details = {
                users: {
                    length: __users?.length,
                    xAxis: [...Object.keys(__u).map(_ => unixToDate({ unix: parseInt(_) }))],
                    yAxis: [...Array.from(Object.values(__u)).map((c: any) => Array.from(c).length)]
                },
                customers: {
                    length: __customers?.length,
                    xAxis: [...Object.keys(__c).map(_ => unixToDate({ unix: parseInt(_) }))],
                    yAxis: [...Array.from(Object.values(__c)).map((c: any) => Array.from(c).length)]
                }
            }

            return Responder(res, HttpStatusCode.Ok, {
                stats,
                details
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    historiquevalidatedcommandes: async (req: Request, res: Response, next: NextFunction) => {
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
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'currency', 'payament_phone', 'createdAt', 'state', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['type']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['unity']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    id_cooperative: idcooperative,
                    state: statusCommandes['payed']
                }
            })
                .then(commandes => {
                    // const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                   const prices = calcPriceAsSomme({ array: commandes, column: 'prix_total' })
                    return Responder(res, HttpStatusCode.Ok, { valorisation: prices,count: commandes.length, rows: commandes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    historiquevalidatedcommandesformember: async (req: Request, res: Response, next: NextFunction) => {
        const { id_member:idcooperative } = req.params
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
                attributes: ['id', 'id_produit', 'type_livraison', 'id_unity', 'createdby', 'id_cooperative', 'transaction', 'qte', 'prix_total', 'currency', 'payament_phone', 'createdAt', 'state', 'state'],
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['tva', 'produit', 'image']
                    },
                    {
                        model: Typelivraisons,
                        required: true,
                        attributes: ['type']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['unity']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['nom', 'postnom', 'phone']
                    }
                ],
                where: {
                    createdby: idcooperative,
                    state: statusCommandes['payed']
                }
            })
                .then(commandes => {
                    // const groupes = groupedDataByColumn({ column: "transaction", data: commandes })
                   const prices = calcPriceAsSomme({ array: commandes, column: 'prix_total' })
                    return Responder(res, HttpStatusCode.Ok, { valorisation: prices,count: commandes.length, rows: commandes })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    historiqueapprovisonnementmember: async (req: Request, res: Response, ) => {
        const { id_member } = req.params as any
        if (!id_member) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative")
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        try {

            Historiquesmembersstocks.belongsTo(Cooperatives)
            Historiquesmembersstocks.belongsTo(Users)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Categories)
            Historiquesmembersstocks.belongsTo(Unites)

            // SECURITY (multi-appartenance) : sans ce filtre, un membre
            // rattaché à PLUSIEURS coopératives exposait son historique
            // d'approvisionnement de TOUTES ses coopératives à n'importe
            // laquelle d'entre elles. On le scoping à la coopérative ACTIVE
            // de l'appelant (celle de son token) - sauf super_admin.
            const where: any = { TblEcomUserId: id_member }
            if (!(roles || []).includes(1) && currentuser?.id_cooperative) {
                where.TblEcomCooperativeId = currentuser.id_cooperative
            }

            Historiquesmembersstocks.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where,
                include: [
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'adresse', 'phone', 'num_enregistrement', 'cooperative']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email'],
                        where: {
                            id: id_member
                        }
                    },
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Categories,
                        required: true,
                        attributes: ['id', 'category']
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    // {
                    //     model: Stocks,
                    //     required: true
                    // }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}