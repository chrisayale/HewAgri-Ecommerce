import { VentesDirectes, VentesDirectesLignes } from '../__models/model.ventesdirectes'
import { randomLongNumber } from './../__helpers/helper.random';
import { Stocks } from "../__models/model.stocks";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Response, Request, NextFunction } from "express";
import { Produits } from '../__models/model.produits';
import { Console, log } from 'console';
import { Cooperatives } from '../__models/model.cooperatives';
import { Hasproducts } from '../__models/model.hasproducts';
import { connect } from '../__databases/connecte';
import { Configs } from '../__models/model.configs';
import { Categories } from '../__models/model.categories';
import { Unites } from '../__models/model.unitemesures';
import { Commandes } from '../__models/model.commandes';
import { Typelivraisons } from '../__models/model.typelivraison';
import { calcPriceAsSomme, getProductDetailsAsRegister } from '../__helpers/helper.all';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Users } from '../__models/model.users';
import { Services } from '../__services/serives.all';
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { calculerDeductionsApprovisionnement } from '../__helpers/helper.deductionsapprovisionnement';
import { calculerPrixProposeAutomatique, calculerVentilationPrixVente, validerMiseEnLigne } from '../__helpers/helper.marketplacepricing';
import { regrouperLotsParProduit, reconstituerQteRestante, indicateursProduitStock } from '../__helpers/helper.stockparproduit';
import { analyserEcoulement } from '../__helpers/helper.ecoulementstock';
import { idsParcellesDemandees, preparerRepartition, LigneRepartition } from '../__helpers/helper.productionparcelles';
import { attacherParcelles, parcellesParId } from '../__services/service.productionparcelles';
import { ProductionsParcelles } from '../__models/model.productionsparcelles';
import { Op } from 'sequelize';

/** Lignes vendues au comptoir (hors annulations), au format des commandes. */
const ventesDirectesCooperative = async (id_cooperative: number): Promise<any[]> => {
    const ventes = await VentesDirectes.findAll({ where: { id_cooperative, statut: 'validee' }, attributes: ['id', 'currency'], raw: true }) as any[]
    if (!ventes.length) return []
    const devise = new Map(ventes.map((v) => [v.id, v.currency]))
    const lignes = await VentesDirectesLignes.findAll({ where: { id_vente: [...devise.keys()] }, attributes: ['id_vente', 'id_produit', 'qte', 'total', 'createdAt'], raw: true }) as any[]
    return lignes.map((l) => ({ id_produit: l.id_produit, qte: l.qte, prix_total: Number(l.total), currency: devise.get(l.id_vente), createdAt: l.createdAt }))
}

export const __controllerStocks = {
    historiqueapprovisionnementpartransaction: async (req: Request, res: Response, next: NextFunction) => {
        const { id_stock } = req.params as any
        if (!id_stock) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative")
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        try {

            Historiquesmembersstocks.belongsTo(Cooperatives)
            Historiquesmembersstocks.belongsTo(Users)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Categories)
            Historiquesmembersstocks.belongsTo(Unites)

            Historiquesmembersstocks.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    TblEcomStockId: id_stock
                },
                include: [
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'adresse', 'phone', 'num_enregistrement', 'cooperative']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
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
                .then(async ({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows: await attacherParcelles(rows) })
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
    historiqueapprovisionnement: async (req: Request, res: Response, next: NextFunction) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative")
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        try {

            Historiquesmembersstocks.belongsTo(Cooperatives)
            Historiquesmembersstocks.belongsTo(Users)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Categories)
            Historiquesmembersstocks.belongsTo(Unites)

            Historiquesmembersstocks.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    TblEcomCooperativeId: id_cooperative
                },
                include: [
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'adresse', 'phone', 'num_enregistrement', 'cooperative']
                    },
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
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
                .then(async ({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows: await attacherParcelles(rows) })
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
    historiqueapprovisionnementmembrecooperative: async (req: Request, res: Response, next: NextFunction) => {
        const { id_membre } = req.params as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative")
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        try {

            Historiquesmembersstocks.belongsTo(Cooperatives)
            Historiquesmembersstocks.belongsTo(Users)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Categories)
            Historiquesmembersstocks.belongsTo(Unites)

            Historiquesmembersstocks.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    // TblEcomCooperativeId: id_membre
                },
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
                            id: id_membre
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
                .then(async ({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows: await attacherParcelles(rows) })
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
    history: async (req: Request, res: Response, next: NextFunction) => {
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        const { idstock } = req.params;
        if (!idstock) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least stockid")
        try {
            Stocks.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Stocks.belongsToMany(Produits, { through: Hasproducts, })// as: 'produits'

            Stocks.findOne({
                where: {
                    id: idstock
                },
                include: [
                    {
                        model: Produits,
                        // as: 'produits',
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'email', 'sigle', 'cooperative', 'description']
                    }
                ]
            })
                .then(async stck => {
                    if (stck instanceof Stocks) {
                        const __mouvements: any[] = []
                        const { __tbl_ecom_cooperative, __tbl_ecom_produits, date_expiration, date_production, createdby, description, id_cooperative, transaction, createdAt, id, updatedAt } = stck.toJSON() as any
                        for (let index = 0; index < __tbl_ecom_produits.length; index++) {
                            const { id: asproduct, __tbl_ecom_hasproducts } = __tbl_ecom_produits[index];
                            const { id: ashasproduct, id_membre, qte, prix_unitaire, prix_plus_commission, currency } = __tbl_ecom_hasproducts
                            // ============================================
                            Commandes.belongsTo(Produits, { foreignKey: "id_produit" })
                            Commandes.belongsTo(Typelivraisons, { foreignKey: "type_livraison" })
                            const cmmds = await Commandes.findAll({
                                include: [
                                    {
                                        model: Produits,
                                        required: false,
                                    },
                                    {
                                        model: Typelivraisons,
                                        required: false,
                                    }
                                ],
                                where: {
                                    id_produit: ashasproduct
                                }
                            })
                            __mouvements.push({
                                ...__tbl_ecom_produits,
                                mouvements: {
                                    ...__tbl_ecom_hasproducts,

                                }
                            })
                        }
                        return Responder(res, HttpStatusCode.Ok, { ...stck.toJSON(), mouvements: __mouvements })
                    } else {
                        log(stck)
                        return Responder(res, HttpStatusCode.InternalServerError, stck)
                    }
                })
                .catch(er => {
                    log(er)
                    return Responder(res, HttpStatusCode.InternalServerError, er)
                })

        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    in: async (req: Request, res: Response) => {
        const { items, description, date_production, date_expiration, campagne, annee } = req.body;
        const { currentuser } = req as any;
        const { __id } = currentuser;

        // SECURITY: id_cooperative used to be trusted as-is from the body,
        // letting any Coop Admin create a stock movement for ANOTHER
        // cooperative just by changing that field. enforceCooperativeId
        // overwrites req.body.id_cooperative with the user's own
        // cooperative (super_admin keeps whatever was sent).
        let id_cooperative: number;
        try {
            id_cooperative = cooperativeIsolation.enforceCooperativeId(req);
        } catch (error: any) {
            return Responder(res, HttpStatusCode.Forbidden, error.message);
        }

        // Vérifications initiales
        if (!id_cooperative || !items) {
            return Responder(res, HttpStatusCode.NotAcceptable, "Request must include 'id_cooperative' and 'items'.");
        }

        if (!Array.isArray(items) || items.length === 0) {
            return Responder(res, HttpStatusCode.NotAcceptable, "Items must be a non-empty array.");
        }

        // Generate a more unique transaction ID with timestamp + random component
        const timestamp = Date.now().toString(36); // base36 timestamp
        const randomPart = randomLongNumber({ length: 10 });
        const id_transaction = `TXN${timestamp}${randomPart}`.substring(0, 50);

        try {
            // Récupération de la configuration
            const configs = await Configs.findOne({ where: { id: 1 } });
            if (!configs) {
                return Responder(res, HttpStatusCode.Conflict, "Configuration parameters are missing.");
            }

            const { taux_change, commission_price } = configs.toJSON() as any;

            // Taux de commission coopérative (voir model.cooperatives.ts
            // taux_commission_vente) - lu UNE FOIS pour tout le lot, snapshoté
            // sur chaque ligne d'historique (voir calculerDeductionsApprovisionnement).
            const coopRow = await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'taux_commission_vente'] });
            const { taux_commission_vente } = (coopRow?.toJSON() as any) || {};

            // Origine des productions : parcelles du membre pour chaque ligne,
            // contrôlées AVANT toute écriture (une erreur refuse l'ensemble,
            // elle n'écarte pas la ligne en silence). Facultatif ici car les
            // versions mobiles déjà installées n'envoient pas ce champ ; le
            // POS à jour l'exige à la saisie.
            const parcellesConnues = await parcellesParId(idsParcellesDemandees(items));
            const repartitions = new Map<any, LigneRepartition[]>();
            for (const item of items) {
                const { erreur, lignes } = preparerRepartition({ qte: item?.qte, id_member: parseInt(item?.id_member), parcelles: item?.parcelles, connues: parcellesConnues });
                if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur);
                repartitions.set(item, lignes);
            }

            // Début de la transaction
            const transaction = await connect.transaction();

            try {
                // Création du stock
                const stock = await Stocks.create(
                    {
                        date_expiration,
                        date_production,
                        createdby: __id,
                        id_cooperative,
                        transaction: id_transaction,
                        description,
                        campagne: campagne || undefined,
                        annee: annee ? parseInt(annee) : undefined,
                    },
                    { transaction }
                );

                const treated: any[] = [];
                const notTreated: any[] = [];
                const liensParcelles: any[] = [];

                // Traitement des items
                for (const item of items) {
                    const {
                        id_produit,
                        qte,
                        prix_unitaire,
                        currency,
                        date_production: asdate_production,
                        id_member: as_id_member,
                        qte_critique,
                    } = item;

                    if (!id_produit || !qte || !prix_unitaire || !currency || !asdate_production || !as_id_member) {
                        notTreated.push(item);
                        continue;
                    }

                    const id_member = parseInt(as_id_member);

                    try {
                        const prd = await Produits.findOne({
                            attributes: ['id', 'produit', 'id_unity', 'id_category', 'id_souscategory', 'image', 'tva'],
                            where: { id: id_produit },
                        });
                        
                        if (!prd) {
                            notTreated.push(item);
                            log("Item not found ==>", )
                            continue;
                        }

                        const { id: asstockid } = stock.toJSON() as any;
                        const { produit, id_unity, id_category, tva } = prd.toJSON() as any;

                        const unit = await Unites.findOne({
                            attributes: ['id', 'unity'],
                            where: { id: id_unity },
                        });

                        if (!produit || !id_category || !id_unity) {
                            notTreated.push(item);
                            continue;
                        }
                        const {unity} = unit?.toJSON() as any
                        const price = await Services.calcProductPrice({ unit_price: prix_unitaire, tva });
                        const value = price * qte//renderAsLisibleNumber({ nombre: price * qte })
                        // Ajout ou mise à jour du produit
                        const [createdItem, created] = await Hasproducts.findOrCreate({
                            where: {
                                TblEcomProduitId: id_produit,
                                TblEcomCooperativeId: id_cooperative,
                            },
                            defaults: {
                                prix_plus_commission: price,
                                currency,
                                tva,
                                qte_critique: qte_critique || 0,
                                prix_unitaire,
                                // Coût de référence immuable (voir
                                // helper.marketplacepricing.ts) - fixé UNIQUEMENT
                                // à la première livraison de ce produit pour
                                // cette coopérative, jamais réécrit ensuite
                                // (ni par les livraisons suivantes, ni par une
                                // édition de prix de vente marketplace).
                                cout_approvisionnement: prix_unitaire,
                                date_production: asdate_production,
                                TblEcomCategoryId: id_category,
                                TblEcomCooperativeId: id_cooperative,
                                TblEcomProduitId: id_produit,
                                TblEcomStockId: asstockid || 0,
                                TblEcomUnitesmesureId: id_unity,
                                qte,
                            },
                            transaction,
                        });

                        if (!created) {
                            // Mise à jour des quantités (stock agrégé par produit/coopérative)
                            // Addition faite par la base : une vente au même instant n'est pas écrasée.
                            await createdItem.increment('qte', { by: qte, transaction });
                        }

                        // DATA INTEGRITY FIX: une ligne d'historique n'était créée
                        // auparavant QUE lors de la toute première livraison d'un
                        // produit pour une coopérative (dans le `if (created)`
                        // ci-dessus) - toutes les livraisons suivantes (le cas
                        // normal pour des récoltes récurrentes à chaque saison)
                        // n'étaient jamais tracées individuellement, seulement
                        // cumulées dans Hasproducts.qte. Créée désormais à CHAQUE
                        // livraison, avec le prix réel de CETTE transaction
                        // (jamais rétrofabriqué pour les lignes déjà existantes).
                        const montant_cdf = currency === 'CDF' ? qte * prix_unitaire : qte * prix_unitaire * taux_change;
                        // Déductions (reçu agriculteur) : appliquées sur le montant brut
                        // DANS LA DEVISE DE LA LIVRAISON (pas le montant converti en CDF),
                        // pour rester lisible pour l'agriculteur dans sa devise de référence.
                        const montant_brut = qte * prix_unitaire;
                        const deductions = calculerDeductionsApprovisionnement({
                            montant_brut,
                            commission_price,
                            taux_commission_vente,
                            retenue: item.retenue,
                        });
                        const historique = await Historiquesmembersstocks.create(
                            {
                                TblEcomUserId: id_member,
                                qte,
                                // Lot FIFO/FEFO : quantité restante avant toute
                                // consommation = quantité livrée (voir
                                // Services.consommerStockLots).
                                qte_restante: qte,
                                date_production: asdate_production,
                                TblEcomCategoryId: id_category,
                                TblEcomCooperativeId: id_cooperative,
                                TblEcomProduitId: id_produit,
                                TblEcomStockId: asstockid || 0,
                                TblEcomUnitesmesureId: id_unity,
                                prix_unitaire,
                                currency,
                                montant_cdf,
                                montant_commission_kivugreen: deductions.montant_commission_kivugreen,
                                montant_commission_cooperative: deductions.montant_commission_cooperative,
                                montant_net_producteur: deductions.montant_net,
                            },
                            { transaction }
                        );

                        const parcelles = repartitions.get(item) || [];
                        for (const p of parcelles) liensParcelles.push({
                            id_historique: (historique as any).id,
                            id_parcelle: p.id_parcelle,
                            id_produit,
                            id_unite: id_unity,
                            id_user: id_member,
                            id_cooperative,
                            qte: p.qte,
                            repartition: p.repartition,
                            campagne: campagne || null,
                            annee: annee ? parseInt(annee) : null,
                        });

                        treated.push({...item, total_price: value, produit, unity, deductions, parcelles});
                    } catch (error) {
                        console.error("Error processing item:", item, error);
                        notTreated.push(item);
                    }
                }

                // Validation de la transaction
                if (treated.length > 0) {
                    // Hors du try par ligne : un échec ici annule toute la livraison.
                    if (liensParcelles.length) await ProductionsParcelles.bulkCreate(liensParcelles, { transaction });
                    await transaction.commit();
                    const prices = calcPriceAsSomme({ array: treated, column: 'total_price' })
                    return Responder(res, HttpStatusCode.Ok, { ...stock.toJSON(), valorisation: prices, produits: treated });
                } else {
                    await transaction.rollback();
                    return Responder(res, HttpStatusCode.Conflict, "No items were successfully processed.");
                }
            } catch (error) {
                await transaction.rollback();
                console.error("Transaction error:", error);
                // Return the actual error message for debugging
                const errorMessage = error instanceof Error ? error.message : String(error);
                return Responder(res, HttpStatusCode.Conflict, errorMessage);
            }
        } catch (error: any) {
            console.error("Error in middleware:", error);
            return Responder(res, HttpStatusCode.InternalServerError, error.message || "An error occurred.");
        }
    },
    list: async (req: Request, res: Response) => {
        try {
            Stocks.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Stocks.belongsToMany(Produits, { through: Hasproducts, })// as: 'produits'

            // SECURITY: this used to return every stock of every cooperative
            // to any authenticated user. cooperativeIsolation.listFilter
            // (mounted on the route) sets req.cooperativeFilter to
            // {id_cooperative: <user's coop>} for non-super-admins, or null
            // (no filter) for super_admin.
            Stocks.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: req.cooperativeFilter || {},
                include: [
                    {
                        model: Produits,
                        // as: 'produits',
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'email', 'sigle', 'cooperative', 'description']
                    }
                ]
            })
                .then(async (rows) => {
                    const __: any[] = []
                    for (let index = 0; index < rows.length; index++) {
                        let items: any[] = []
                        const { __tbl_ecom_produits } = rows[index].toJSON() as any;
                        for (let index = 0; index < __tbl_ecom_produits.length; index++) {
                            const { id, produit, __tbl_ecom_hasproducts } = __tbl_ecom_produits[index] as any;
                            const { TblEcomProduitId, TblEcomCategoryId, TblEcomUnitesmesureId, id_membre } = __tbl_ecom_hasproducts;
                            const member = await Users.findOne({
                                where: {
                                    id: id_membre
                                },
                                attributes: ['id', 'nom', 'postnom', 'prenom', 'phone']
                            })
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomCategoryId
                                }
                            })
                            const uni = await Unites.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomUnitesmesureId
                                }
                            })
                            items.push({
                                ...__tbl_ecom_produits[index],
                                __tbl_ecom_categories: cat?.toJSON(),
                                __tbl_ecom_unitesmesures: uni?.toJSON(),
                                __tbl_member: member?.toJSON()
                            })
                        }
                        __.push({
                            ...rows[index].toJSON() as any,
                            __tbl_ecom_produits: [...items]
                        })
                    }
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __ })
                })
                .catch(error => {
                    return Responder(res, HttpStatusCode.Conflict, error)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    getonebycoopec: async (req: Request, res: Response) => {
        const { idcooperative } = req.params;
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idcooperative")
        try {
            Stocks.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Stocks.belongsToMany(Produits, { through: Hasproducts })// as: 'produits'
            Stocks.findAll({
                order: [
                    ['id', 'DESC'],
                ],
                where: {},
                include: [
                    {
                        model: Produits,
                        // as: 'produits',
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        where: {
                            id: parseInt(idcooperative)
                        },
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'email', 'sigle', 'cooperative', 'description']
                    }
                ]
            })
                .then(async (rows) => {
                    const __: any[] = []
                    for (let index = 0; index < rows.length; index++) {
                        let items: any[] = []
                        const { __tbl_ecom_produits } = rows[index].toJSON() as any;
                        for (let index = 0; index < __tbl_ecom_produits.length; index++) {
                            const { id, produit, __tbl_ecom_hasproducts } = __tbl_ecom_produits[index] as any;
                            const { TblEcomProduitId, TblEcomCategoryId, TblEcomUnitesmesureId, id_membre } = __tbl_ecom_hasproducts;
                            const member = await Users.findOne({
                                where: {
                                    id: id_membre
                                },
                                attributes: ['id', 'nom', 'postnom', 'prenom', 'phone']
                            })
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomCategoryId
                                }
                            })
                            const uni = await Unites.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomUnitesmesureId
                                }
                            })
                            items.push({
                                ...__tbl_ecom_produits[index],
                                __tbl_ecom_categories: cat?.toJSON(),
                                __tbl_ecom_unitesmesures: uni?.toJSON(),
                                __tbl_member: member?.toJSON()
                            })
                        }
                        __.push({
                            ...rows[index].toJSON() as any,
                            __tbl_ecom_produits: [...items]
                        })
                    }
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __ })
                })
                .catch(error => {
                    log(error)
                    return Responder(res, HttpStatusCode.Conflict, error)
                })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    getonebyid: async (req: Request, res: Response) => {
        const { idstock } = req.params;
        if (!idstock) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idstock")
        try {
            Stocks.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Stocks.belongsToMany(Produits, { through: Hasproducts, })// as: 'produits'
            Stocks.findAll({
                where: {
                    id: idstock
                },
                include: [
                    {
                        model: Produits,
                        // as: 'produits',
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        // where: {
                        //     id: idcooperative
                        // },
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'email', 'sigle', 'cooperative', 'description']
                    }
                ]
            })
                .then(async (rows) => {
                    const __: any[] = []
                    for (let index = 0; index < rows.length; index++) {
                        let items: any[] = []
                        const { __tbl_ecom_produits } = rows[index].toJSON() as any;
                        for (let index = 0; index < __tbl_ecom_produits.length; index++) {
                            const { id, produit, __tbl_ecom_hasproducts } = __tbl_ecom_produits[index] as any;
                            const { TblEcomProduitId, TblEcomCategoryId, TblEcomUnitesmesureId, id_membre } = __tbl_ecom_hasproducts;
                            const member = await Users.findOne({
                                where: {
                                    id: id_membre
                                },
                                attributes: ['id', 'nom', 'postnom', 'prenom', 'phone']
                            })
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomCategoryId
                                }
                            })
                            const uni = await Unites.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomUnitesmesureId
                                }
                            })
                            items.push({
                                ...__tbl_ecom_produits[index],
                                __tbl_ecom_categories: cat?.toJSON(),
                                __tbl_ecom_unitesmesures: uni?.toJSON(),
                                __tbl_member: member?.toJSON()
                            })
                        }
                        __.push({
                            ...rows[index].toJSON() as any,
                            __tbl_ecom_produits: [...items]
                        })
                    }
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __ })
                })
                .catch(error => {
                    log(error)
                    return Responder(res, HttpStatusCode.Conflict, error)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    getasregister: async (req: Request, res: Response) => {
        const { id_cooperative: idstock } = req.params;
        if (!idstock) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idstock")
        try {
            Stocks.belongsTo(Cooperatives, { foreignKey: "id_cooperative" })
            Stocks.belongsToMany(Produits, { through: Hasproducts, })// as: 'produits'
            Stocks.findAll({
                where: {
                    id_cooperative: idstock
                },
                include: [
                    {
                        model: Produits,
                        // as: 'produits',
                        required: true,
                        attributes: ['id', 'produit']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        where: {
                            id: idstock
                        },
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'email', 'sigle', 'cooperative', 'description']
                    }
                ]
            })
                .then(async (rows) => {
                    const __: any[] = []
                    for (let index = 0; index < rows.length; index++) {
                        let items: any[] = []
                        const { __tbl_ecom_produits } = rows[index].toJSON() as any;
                        for (let index = 0; index < __tbl_ecom_produits.length; index++) {
                            const { id, produit, __tbl_ecom_hasproducts } = __tbl_ecom_produits[index] as any;
                            const { TblEcomProduitId, TblEcomCategoryId, TblEcomUnitesmesureId, id_membre, qte_critique } = __tbl_ecom_hasproducts;
                            const member = await Users.findOne({
                                where: {
                                    id: id_membre
                                },
                                attributes: ['id', 'nom', 'postnom', 'prenom', 'phone']
                            })
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomCategoryId
                                }
                            })
                            const uni = await Unites.findOne({
                                // raw: true,
                                where: {
                                    id: TblEcomUnitesmesureId
                                }
                            })
                            items.push({
                                ...__tbl_ecom_produits[index],
                                __tbl_ecom_categories: cat?.toJSON(),
                                __tbl_ecom_unitesmesures: uni?.toJSON(),
                                __tbl_member: member?.toJSON()
                            })
                        }
                        __.push({
                            ...rows[index].toJSON() as any,
                            __tbl_ecom_produits: [...items]
                        })
                    }
                    const infos = getProductDetailsAsRegister({ data: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: infos.length, rows: infos })
                })
                .catch(error => {
                    log(error)
                    return Responder(res, HttpStatusCode.Conflict, error)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    editpriceonmarketplaec: async (req: Request, res: Response, ) => {
        const {id_produit_on_marketplce:id_produit, price, currency} = req.body
        const { currentuser } = req as any;
        const { __id } = currentuser;

        // SECURITY: id_cooperative used to be trusted from the body, which let
        // a Coop Admin edit prices of products belonging to another
        // cooperative just by sending its id. Forced from the token instead.
        let id_cooperative: number;
        try {
            id_cooperative = cooperativeIsolation.enforceCooperativeId(req);
        } catch (error: any) {
            return Responder(res, HttpStatusCode.Forbidden, error.message);
        }

        if(!id_produit || !price || !currency || !id_cooperative) return Responder(res, 401, "This request must have at least !id_produit || !price || !currency")
        const transaction = await connect.transaction();

        try {

            const hasproduct = await Hasproducts.findOne({
                where: {
                    id: id_produit,
                    TblEcomCooperativeId: id_cooperative
                }
            })

            if(!hasproduct) return Responder(res, HttpStatusCode.NotFound, `Product not found on this server ==> hasProductOnMarketPlace`)
            const pricePlusCommission = await Services.calcProductPrice({unit_price: price, tva: 0})

            hasproduct.update({
                currency: currency,
                prix_unitaire: price,
                prix_plus_commission: price
            }, {transaction})
            .then(async _ => {
                await transaction.commit()
                return Responder(res, HttpStatusCode.Ok, req.body)
            })
            .catch(async err => {
                await transaction.rollback()
                return Responder(res, HttpStatusCode.InternalServerError, null)
            })

        } catch (error) {
            await transaction.rollback()
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Regroupe le stock d'une coopérative PAR PRODUIT (écran de gestion des
     * stocks POS) : quantité totale disponible (unité + équivalence kg),
     * méthode FIFO/FEFO active, lot prioritaire, détail des lots par
     * saison/année - voir helper.stockparproduit.ts. Basé sur
     * Historiquesmembersstocks.qte_restante (le ledger réellement consommé
     * par Services.consommerStockLots), pas Hasproducts.qte (agrégat
     * marketplace) - source de vérité FIFO/FEFO.
     */
    parProduit: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : idcooperative.")
        try {
            Historiquesmembersstocks.belongsTo(Stocks)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Unites)
            Historiquesmembersstocks.belongsTo(Users)
            Historiquesmembersstocks.belongsTo(Categories)
            Hasproducts.belongsTo(Produits)
            Hasproducts.belongsTo(Unites)
            Hasproducts.belongsTo(Categories)

            const [lignes, hasproducts] = await Promise.all([
                // qte_restante NULL = ligne antérieure au suivi par lot
                // (reconstituée plus bas à partir du stock agrégé).
                Historiquesmembersstocks.findAll({
                    where: { TblEcomCooperativeId: idcooperative, [Op.or]: [{ qte_restante: { [Op.gt]: 0 } }, { qte_restante: null }] } as any,
                    include: [
                        { model: Stocks, required: false, attributes: ['id', 'date_expiration', 'campagne', 'annee', 'transaction'] },
                        { model: Produits, required: true, attributes: ['id', 'produit', 'methode_gestion_stock', 'image'] },
                        { model: Unites, required: false, attributes: ['id', 'unity', 'equival_kgs'] },
                        { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'prenom'] },
                        { model: Categories, required: false, attributes: ['id', 'category'] },
                    ],
                    order: [['id', 'DESC']],
                }),
                // Pour exposer id_hasproduct/qte_en_ligne/est_en_ligne au POS
                // (nécessaire pour "Mettre en ligne" - voir mettreEnLigne()),
                // le seuil critique, le coût de référence et les produits en rupture.
                Hasproducts.findAll({
                    where: { TblEcomCooperativeId: idcooperative },
                    include: [
                        { model: Produits, required: false, attributes: ['id', 'produit', 'methode_gestion_stock', 'image'] },
                        { model: Unites, required: false, attributes: ['id', 'unity', 'equival_kgs'] },
                        { model: Categories, required: false, attributes: ['id', 'category'] },
                    ],
                }),
            ])
            const hasproductParProduit = new Map<number, any>()
            for (const h of hasproducts) {
                const hj = h.toJSON() as any
                hasproductParProduit.set(hj.TblEcomProduitId, hj)
            }

            const parProduitMap = new Map<number, { produit: string, image: any, categorie: any, methode: 'FIFO' | 'FEFO', unity: string, equival_kgs: number, lignes: any[] }>()
            for (const ligne of lignes) {
                const l = ligne.toJSON() as any
                const idProduit = l.TblEcomProduitId
                if (!parProduitMap.has(idProduit)) {
                    parProduitMap.set(idProduit, {
                        produit: l.__tbl_ecom_produit?.produit,
                        image: l.__tbl_ecom_produit?.image ?? null,
                        categorie: l.__tbl_ecom_category?.category ?? null,
                        methode: l.__tbl_ecom_produit?.methode_gestion_stock === 'FEFO' ? 'FEFO' : 'FIFO',
                        unity: l.__tbl_ecom_unitesmesure?.unity,
                        equival_kgs: l.__tbl_ecom_unitesmesure?.equival_kgs,
                        lignes: [],
                    })
                }
                parProduitMap.get(idProduit)!.lignes.push(l)
            }

            const versLot = (l: any, qte: number, reconstitue: boolean) => ({
                id: l.id,
                qte,
                qte_entree: Number(l.qte) || 0,
                date_entree: l.date_production || l.createdAt,
                date_enregistrement: l.createdAt,
                date_expiration: l.__tbl_ecom_stock?.date_expiration,
                campagne: l.__tbl_ecom_stock?.campagne,
                annee: l.__tbl_ecom_stock?.annee,
                transaction: l.__tbl_ecom_stock?.transaction ?? null,
                prix_unitaire: l.prix_unitaire ?? null,
                currency: l.currency ?? null,
                producteur: l.__tbl_ecom_user ? { id: l.__tbl_ecom_user.id, nom: [l.__tbl_ecom_user.nom, l.__tbl_ecom_user.postnom, l.__tbl_ecom_user.prenom].filter(Boolean).join(' ') } : (l.TblEcomUserId ? { id: l.TblEcomUserId, nom: null } : null),
                reconstitue,
            })

            const resultat: any[] = Array.from(parProduitMap.entries()).map(([id_produit, info]) => {
                const hp = hasproductParProduit.get(id_produit)
                const suivis = info.lignes.filter(l => l.qte_restante !== null && l.qte_restante !== undefined)
                const anciens = info.lignes.filter(l => l.qte_restante === null || l.qte_restante === undefined)
                const restantSuivi = suivis.reduce((s, l) => s + (Number(l.qte_restante) || 0), 0)
                const repartition = anciens.length
                    ? reconstituerQteRestante(anciens.map(l => ({ id: l.id, qte: Number(l.qte) || 0, date_entree: l.date_production || l.createdAt })), hp ? Math.max(0, (Number(hp.qte) || 0) - restantSuivi) : null)
                    : {}
                const lots = [
                    ...suivis.map(l => versLot(l, Number(l.qte_restante) || 0, false)),
                    ...anciens.map(l => versLot(l, repartition[l.id] || 0, true)),
                ]
                const regroupe = regrouperLotsParProduit({ id_produit, lots, methode: info.methode, equival_kgs: info.equival_kgs })
                const cout = hp ? Number(hp.cout_approvisionnement ?? hp.prix_unitaire) || null : null
                return {
                    produit: info.produit,
                    image: info.image,
                    categorie: info.categorie,
                    unity: info.unity,
                    ...regroupe,
                    nb_producteurs: new Set(regroupe.lots.map((l: any) => l.producteur?.id).filter(Boolean)).size,
                    lots_reconstitues: anciens.length > 0,
                    stock_agrege: hp ? Number(hp.qte) || 0 : null,
                    cout_unitaire: cout,
                    currency_cout: hp?.currency ?? null,
                    ...indicateursProduitStock({ lots: regroupe.lots, qte_disponible: regroupe.qte_totale_disponible, qte_critique: hp?.qte_critique, cout_unitaire: cout, stock_agrege: hp ? Number(hp.qte) || 0 : null }),
                    id_hasproduct: hp?.id ?? null,
                    est_en_ligne: !!hp?.est_en_ligne,
                    qte_en_ligne: hp?.qte_en_ligne ?? 0,
                    prix_en_ligne: hp?.prix_plus_commission ?? null,
                    currency_en_ligne: hp?.currency ?? null,
                }
            })

            // Produits connus du stock agrégé mais sans aucun lot disponible :
            // ruptures (à réapprovisionner) ou stock sans lot traçable.
            for (const [id_produit, hp] of hasproductParProduit.entries()) {
                if (parProduitMap.has(id_produit)) continue
                const qte = Number(hp.qte) || 0
                const cout = Number(hp.cout_approvisionnement ?? hp.prix_unitaire) || null
                resultat.push({
                    produit: hp.__tbl_ecom_produit?.produit || `Produit #${id_produit}`,
                    image: hp.__tbl_ecom_produit?.image ?? null,
                    categorie: hp.__tbl_ecom_category?.category ?? null,
                    unity: hp.__tbl_ecom_unitesmesure?.unity,
                    id_produit,
                    qte_totale_disponible: Math.max(0, qte),
                    qte_totale_disponible_kg: parseFloat((Math.max(0, qte) * (Number(hp.__tbl_ecom_unitesmesure?.equival_kgs) || 0)).toFixed(3)),
                    methode: hp.__tbl_ecom_produit?.methode_gestion_stock === 'FEFO' ? 'FEFO' : 'FIFO',
                    lot_prioritaire: null,
                    lots: [],
                    nb_producteurs: 0,
                    lots_reconstitues: false,
                    sans_lot: qte > 0,
                    stock_agrege: qte,
                    cout_unitaire: cout,
                    currency_cout: hp.currency ?? null,
                    ...indicateursProduitStock({ lots: [], qte_disponible: Math.max(0, qte), qte_critique: hp.qte_critique, cout_unitaire: cout, stock_agrege: qte }),
                    id_hasproduct: hp.id ?? null,
                    est_en_ligne: !!hp.est_en_ligne,
                    qte_en_ligne: hp.qte_en_ligne ?? 0,
                    prix_en_ligne: hp.prix_plus_commission ?? null,
                    currency_en_ligne: hp.currency ?? null,
                })
            }

            return Responder(res, HttpStatusCode.Ok, { count: resultat.length, rows: resultat })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Écoulement du stock par produit (écran POS "Stock écoulé") : ruptures,
     * produits sous le seuil, couverture en jours, vitesse de vente et
     * quantité à réapprovisionner - voir helper.ecoulementstock.ts.
     * Ventes = commandes payées (state 2, 3, 4 ; 0 = non payée, 1 = annulée)
     * et ventes directes au comptoir non annulées.
     */
    ecoulement: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : idcooperative.")
        try {
            Hasproducts.belongsTo(Produits)
            Hasproducts.belongsTo(Unites)
            Hasproducts.belongsTo(Categories)
            const [hasproducts, historiques, commandes, directes] = await Promise.all([
                Hasproducts.findAll({
                    where: { TblEcomCooperativeId: idcooperative },
                    include: [
                        { model: Produits, required: false, attributes: ['id', 'produit', 'image'] },
                        { model: Unites, required: false, attributes: ['id', 'unity'] },
                        { model: Categories, required: false, attributes: ['id', 'category'] },
                    ],
                }),
                Historiquesmembersstocks.findAll({
                    where: { TblEcomCooperativeId: idcooperative },
                    attributes: ['TblEcomProduitId', 'TblEcomUserId', 'qte', 'date_production', 'createdAt'],
                    raw: true,
                }),
                Commandes.findAll({
                    where: { id_cooperative: idcooperative, state: { [Op.in]: [2, 3, 4] } },
                    attributes: ['id_produit', 'qte', 'prix_total', 'currency', 'createdAt'],
                    raw: true,
                }),
                ventesDirectesCooperative(Number(idcooperative)),
            ])
            const produits = hasproducts.map((h) => {
                const hp = h.toJSON() as any
                return {
                    id_produit: hp.TblEcomProduitId, id_hasproduct: hp.id,
                    produit: hp.__tbl_ecom_produit?.produit || `Produit #${hp.TblEcomProduitId}`,
                    image: hp.__tbl_ecom_produit?.image ?? null, categorie: hp.__tbl_ecom_category?.category ?? null,
                    unity: hp.__tbl_ecom_unitesmesure?.unity || 'kg',
                    qte: Number(hp.qte) || 0, qte_critique: Number(hp.qte_critique) || 0,
                    cout_unitaire: Number(hp.cout_approvisionnement ?? hp.prix_unitaire) || null, currency_cout: hp.currency ?? null,
                    dernier_mouvement: hp.updatedAt,
                }
            })
            const entrees = (historiques as any[]).map((h) => ({ id_produit: h.TblEcomProduitId, qte: Number(h.qte) || 0, date: h.date_production || h.createdAt, id_membre: h.TblEcomUserId }))
            const ventes = [...(commandes as any[]), ...directes].map((c) => ({ id_produit: c.id_produit, qte: Number(c.qte) || 0, prix_total: c.prix_total, currency: c.currency, date: c.createdAt }))
            return Responder(res, HttpStatusCode.Ok, analyserEcoulement({ produits, entrees, ventes }))
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Prix de vente proposé automatiquement pour UN produit en stock (voir
     * helper.marketplacepricing.ts) - basé sur son coût d'approvisionnement
     * de référence (Hasproducts.cout_approvisionnement) et les taux de
     * commission courants (Configs.commission_price, Cooperatives.
     * taux_commission_vente). Le POS reste libre d'ignorer cette
     * proposition - jamais imposée.
     */
    proposerPrixVente: async (req: Request, res: Response) => {
        const { idhasproduct } = req.params as any
        if (!idhasproduct) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : idhasproduct.")
        try {
            const hasproduct = await Hasproducts.findOne({ where: { id: idhasproduct } })
            if (!hasproduct) return Responder(res, HttpStatusCode.NotFound, "Produit en stock introuvable.")
            const { cout_approvisionnement, prix_unitaire, qte, TblEcomCooperativeId } = hasproduct.toJSON() as any

            const { currentuser } = req as any
            const roles: number[] = currentuser?.roles || []
            if (!roles.includes(1) && currentuser?.id_cooperative !== TblEcomCooperativeId) {
                return Responder(res, HttpStatusCode.Forbidden, "Ce produit en stock n'appartient pas à votre coopérative.")
            }
            const cout = cout_approvisionnement ?? prix_unitaire

            const [config, coop] = await Promise.all([
                Configs.findOne({ order: [['id', 'DESC']] }),
                Cooperatives.findOne({ where: { id: TblEcomCooperativeId }, attributes: ['id', 'taux_commission_vente'] }),
            ])
            const { commission_price } = (config?.toJSON() as any) || {}
            const { taux_commission_vente } = (coop?.toJSON() as any) || {}

            const prix_propose = calculerPrixProposeAutomatique({ cout_unitaire: cout, commission_price, taux_commission_vente })

            return Responder(res, HttpStatusCode.Ok, {
                cout_approvisionnement: cout,
                qte_disponible: qte,
                taux_commission_kivugreen: commission_price || 0,
                taux_commission_cooperative: taux_commission_vente || 0,
                prix_propose,
                ventilation: calculerVentilationPrixVente({ prix_vente: prix_propose, cout_unitaire: cout, commission_price, taux_commission_vente }),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * "Mettre en ligne" : publie une quantité choisie (<= stock disponible)
     * à un prix choisi (proposé automatiquement mais librement modifiable)
     * sur le marketplace - voir controller.marketplaces.ts (filtre
     * désormais est_en_ligne=true). Isolation : id_cooperative forcé depuis
     * le token (jamais depuis le body), même convention que
     * editpriceonmarketplaec ci-dessus.
     */
    mettreEnLigne: async (req: Request, res: Response) => {
        const { id_hasproduct, prix_vente, qte_en_ligne, currency } = req.body
        if (!id_hasproduct || !prix_vente || !qte_en_ligne) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : id_hasproduct, prix_vente, qte_en_ligne.")
        let id_cooperative: number
        try {
            id_cooperative = cooperativeIsolation.enforceCooperativeId(req)
        } catch (error: any) {
            return Responder(res, HttpStatusCode.Forbidden, error.message)
        }
        try {
            const hasproduct = await Hasproducts.findOne({ where: { id: id_hasproduct, TblEcomCooperativeId: id_cooperative } })
            if (!hasproduct) return Responder(res, HttpStatusCode.NotFound, "Produit en stock introuvable pour votre coopérative.")
            const { qte, cout_approvisionnement, prix_unitaire, est_en_ligne } = hasproduct.toJSON() as any
            if (est_en_ligne) return Responder(res, HttpStatusCode.Conflict, "Ce produit est déjà en ligne - utilisez la modification pour changer le prix/la quantité.")

            const decision = validerMiseEnLigne({ qte_en_ligne: parseFloat(qte_en_ligne), qte_disponible: qte, prix_vente: parseFloat(prix_vente) })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            await hasproduct.update({
                est_en_ligne: true,
                qte_en_ligne: parseFloat(qte_en_ligne),
                prix_plus_commission: parseFloat(prix_vente),
                currency: currency || undefined,
            })

            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const { commission_price } = (config?.toJSON() as any) || {}
            const coop = await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'taux_commission_vente'] })
            const { taux_commission_vente } = (coop?.toJSON() as any) || {}

            return Responder(res, HttpStatusCode.Ok, {
                hasproduct,
                ventilation: calculerVentilationPrixVente({ prix_vente: parseFloat(prix_vente), cout_unitaire: cout_approvisionnement ?? prix_unitaire, commission_price, taux_commission_vente }),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Modifie le prix et/ou la quantité d'un produit DÉJÀ en ligne - mise à
     * jour immédiate côté marketplace (la lecture e-commerce lit toujours
     * Hasproducts directement, jamais une copie figée).
     */
    modifierEnLigne: async (req: Request, res: Response) => {
        const { id_hasproduct, prix_vente, qte_en_ligne } = req.body
        if (!id_hasproduct) return Responder(res, HttpStatusCode.NotAcceptable, "Ce champ est requis : id_hasproduct.")
        let id_cooperative: number
        try {
            id_cooperative = cooperativeIsolation.enforceCooperativeId(req)
        } catch (error: any) {
            return Responder(res, HttpStatusCode.Forbidden, error.message)
        }
        try {
            const hasproduct = await Hasproducts.findOne({ where: { id: id_hasproduct, TblEcomCooperativeId: id_cooperative } })
            if (!hasproduct) return Responder(res, HttpStatusCode.NotFound, "Produit en stock introuvable pour votre coopérative.")
            const { qte, est_en_ligne } = hasproduct.toJSON() as any
            if (!est_en_ligne) return Responder(res, HttpStatusCode.Conflict, "Ce produit n'est pas en ligne - utilisez \"Mettre en ligne\" d'abord.")

            const decision = validerMiseEnLigne({
                qte_en_ligne: qte_en_ligne !== undefined ? parseFloat(qte_en_ligne) : (hasproduct.toJSON() as any).qte_en_ligne,
                qte_disponible: qte,
                prix_vente: prix_vente !== undefined ? parseFloat(prix_vente) : (hasproduct.toJSON() as any).prix_plus_commission,
            })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)

            await hasproduct.update({
                ...(prix_vente !== undefined ? { prix_plus_commission: parseFloat(prix_vente) } : {}),
                ...(qte_en_ligne !== undefined ? { qte_en_ligne: parseFloat(qte_en_ligne) } : {}),
            })
            return Responder(res, HttpStatusCode.Ok, hasproduct)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Retire un produit de la ligne (dépublication) - redevient invisible
     * sur le marketplace immédiatement (filtre est_en_ligne).
     */
    retirerDeLigne: async (req: Request, res: Response) => {
        const { id_hasproduct } = req.body
        if (!id_hasproduct) return Responder(res, HttpStatusCode.NotAcceptable, "Ce champ est requis : id_hasproduct.")
        let id_cooperative: number
        try {
            id_cooperative = cooperativeIsolation.enforceCooperativeId(req)
        } catch (error: any) {
            return Responder(res, HttpStatusCode.Forbidden, error.message)
        }
        try {
            const hasproduct = await Hasproducts.findOne({ where: { id: id_hasproduct, TblEcomCooperativeId: id_cooperative } })
            if (!hasproduct) return Responder(res, HttpStatusCode.NotFound, "Produit en stock introuvable pour votre coopérative.")
            await hasproduct.update({ est_en_ligne: false, qte_en_ligne: 0 })
            return Responder(res, HttpStatusCode.Ok, hasproduct)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Transitions du statut de paiement KivuGreen-HewAgri -> coopérative sur
     * une ligne d'approvisionnement (voir reçu : paiement après validation
     * qualité/quantité, sous 7 jours). Réservées platformAdminOnly (jamais la
     * coopérative elle-même, qui ne fait que consulter via
     * __controllerCooperatives.syntheseFinanciere).
     */
    validerQualiteKivugreen: async (req: Request, res: Response) => {
        const { idhistorique } = req.params as any
        if (!idhistorique) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idhistorique in params !")
        try {
            const ligne = await Historiquesmembersstocks.findOne({ where: { id: idhistorique } })
            if (!ligne) return Responder(res, HttpStatusCode.NotFound, "Ligne d'approvisionnement introuvable !")
            const { statut_validation_kivugreen } = ligne.toJSON() as any
            if (statut_validation_kivugreen !== 'en_attente') {
                return Responder(res, HttpStatusCode.Conflict, `Cette ligne est déjà au statut '${statut_validation_kivugreen}'.`)
            }
            await ligne.update({ statut_validation_kivugreen: 'validee', date_validation_qualite: new Date().toISOString().slice(0, 10) })
            return Responder(res, HttpStatusCode.Ok, ligne)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    payerKivugreen: async (req: Request, res: Response) => {
        const { idhistorique } = req.params as any
        if (!idhistorique) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idhistorique in params !")
        try {
            const ligne = await Historiquesmembersstocks.findOne({ where: { id: idhistorique } })
            if (!ligne) return Responder(res, HttpStatusCode.NotFound, "Ligne d'approvisionnement introuvable !")
            const { statut_validation_kivugreen } = ligne.toJSON() as any
            if (statut_validation_kivugreen !== 'validee') {
                return Responder(res, HttpStatusCode.Conflict, "La qualité/quantité doit être validée avant tout paiement (statut 'validee' requis).")
            }
            await ligne.update({ statut_validation_kivugreen: 'payee', date_paiement_kivugreen: new Date().toISOString().slice(0, 10) })
            return Responder(res, HttpStatusCode.Ok, ligne)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}