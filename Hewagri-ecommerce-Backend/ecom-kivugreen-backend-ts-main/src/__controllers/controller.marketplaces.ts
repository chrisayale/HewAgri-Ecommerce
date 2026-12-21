import { lireChoixTransporteurs, lireIdsServices } from '../__helpers/helper.trajets';
import { randomLongNumber } from './../__helpers/helper.random';
import { Emballages } from "../__models/model.emballages";
import { conditionnementProduit } from "../__helpers/helper.emballage";
import { Hasproducts } from "../__models/model.hasproducts";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { NextFunction, Request, Response } from "express";
import { Op } from "sequelize";
import { Produits } from "../__models/model.produits";
import { log } from "console";
import { Unites } from "../__models/model.unitemesures";
import { Stocks } from "../__models/model.stocks";
import { Cooperatives } from "../__models/model.cooperatives";
import { Commandes } from '../__models/model.commandes';
import { Services } from '../__services/serives.all';
import { Categories } from '../__models/model.categories';
import { Provinces } from '../__models/model.provinces';
import { Territoires } from '../__models/model.territoires';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { saisonAgricole, syntheseProduction } from '../__helpers/helper.production';

/**
 * Origine et production d'une offre (fiche produit) : lieu de production
 * (coopérative, territoire, province, GPS), lots disponibles, nombre de
 * producteurs, période et saison(s) de récolte - voir helper.production.ts.
 */
async function infosProduction(offre: any) {
    const coopId = offre?.__tbl_ecom_cooperative?.id ?? offre?.TblEcomCooperativeId
    const produitId = offre?.TblEcomProduitId ?? offre?.__tbl_ecom_produit?.id
    const coop = (await Cooperatives.findOne({ where: { id: coopId }, attributes: ['id', 'cooperative', 'sigle', 'adresse', 'coordonnees_gps', 'id_province', 'id_territoire', 'cultures_cultivees', 'description', 'isformel', 'num_enregistrement'] }))?.toJSON() as any
    const [province, territoire, lots] = await Promise.all([
        coop?.id_province ? Provinces.findOne({ where: { id: coop.id_province }, attributes: ['province'] }) : null,
        coop?.id_territoire ? Territoires.findOne({ where: { id: coop.id_territoire }, attributes: ['territoire'] }) : null,
        Historiquesmembersstocks.findAll({ where: { TblEcomProduitId: produitId, TblEcomCooperativeId: coopId }, attributes: ['id', 'date_production', 'qte', 'qte_restante', 'TblEcomUserId', 'TblEcomStockId'] }),
    ])
    const lotsJson = lots.map((l) => l.toJSON() as any)
    const stocks = lotsJson.length ? (await Stocks.findAll({ where: { id: lotsJson.map((l) => l.TblEcomStockId).filter(Boolean) }, attributes: ['id', 'campagne', 'annee', 'date_expiration'] })).map((s) => s.toJSON() as any) : []
    const mStock = new Map(stocks.map((s) => [Number(s.id), s]))
    const synthese = syntheseProduction(lotsJson.map((l) => {
        const st = mStock.get(Number(l.TblEcomStockId))
        return { date_production: l.date_production, qte: l.qte, qte_restante: l.qte_restante, id_membre: l.TblEcomUserId, campagne: st?.campagne, annee: st?.annee, date_expiration: st?.date_expiration }
    }))
    // Pas de lot tracé : on retombe sur la date de production de l'offre elle-même.
    if (synthese.nombre_lots === 0 && offre?.date_production) {
        const s = saisonAgricole(offre.date_production)
        synthese.premiere_production = synthese.derniere_production = String(offre.date_production).slice(0, 10)
        if (s) synthese.saisons = [s.libelle]
    }
    let cultures: string[] = []
    try { const c = typeof coop?.cultures_cultivees === 'string' ? JSON.parse(coop.cultures_cultivees) : coop?.cultures_cultivees; cultures = Array.isArray(c) ? c.map(String) : [] } catch { cultures = [] }
    return {
        lieu: {
            cooperative: coop?.cooperative || coop?.sigle || null,
            adresse: coop?.adresse || null,
            territoire: (territoire as any)?.toJSON?.().territoire || null,
            province: (province as any)?.toJSON?.().province || null,
            coordonnees_gps: coop?.coordonnees_gps || null,
            formelle: coop?.isformel === undefined ? null : Boolean(coop.isformel),
            num_enregistrement: coop?.num_enregistrement || null,
        },
        cultures,
        ...synthese,
    }
}

export const __controllerMarketplace = {
    // Devis du panier en lecture seule (aucune commande créée) - voir Services.devisCommande.
    devis: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { items, type_livraison, mode_livraison, currency_payement, shipped_to, payament_phone, id_zone, services, choix_transporteurs } = req.body || {}
            if (!Array.isArray(items) || items.length === 0) return Responder(res, HttpStatusCode.NotAcceptable, "Le panier est vide.")
            const devis = await Services.devisCommande({
                items, type_livraison, mode_livraison, currency_payement, shipped_to, payament_phone, id_zone,
                services: lireIdsServices(services), choix_transporteurs: lireChoixTransporteurs(choix_transporteurs),
            })
            return Responder(res, HttpStatusCode.Ok, devis)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    placecommand: async (req: Request, res: Response, next: NextFunction) => {
        try {
            await Services.placecommande({ req, res, next, id_transaction: null })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    replacecommande: async (req: Request, res: Response, next: NextFunction) => {
        const { id_transaction } = req.body as any;
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        if (!id_transaction || !__id) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least id_transaction ")
        try {
            const cmmds = await Commandes.findAll({
                raw: true,
                where: {
                    transaction: id_transaction,
                    createdby: __id,
                    state: 0
                }
            })
            if (cmmds.length > 0) {
                const { type_livraison, payament_phone, currency: currency_payement, shipped_to, id_produit, qte, id_cooperative } = cmmds[0]
                const items: any[] = []
                for (let i = 0; i < cmmds.length; i++) {
                    const { id_produit: as_id_produit, qte: as_qte, id_cooperative } = cmmds[i] as any
                    const has_product = await Hasproducts.findOne({
                        raw: true,
                        where: {
                            TblEcomCooperativeId: id_cooperative,
                            TblEcomProduitId: as_id_produit
                        }
                    })
                    const { id: as_id_product_from } = has_product as any
                    items.push({
                        "id_produit": as_id_product_from,
                        "qte": as_qte
                    })
                }
                req.body = { type_livraison, payament_phone, currency_payement, shipped_to, retry: true, items, }
                log(req.body)
                await Services.placecommande({ req, res, next, id_transaction })
            } else {
                log(cmmds)
                return Responder(res, HttpStatusCode.BadRequest, "We can not process cause the list of commandes is empty !")
            }
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    marketplaceoneproductbyid: async (req: Request, res: Response, next: NextFunction) => {
        const { idproduit } = req.params

        try {

            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)

            log("Product is ===> ", typeof idproduit)

            Hasproducts.findAll({
                include: [
                    {
                        model: Produits,
                        required: true,
                        // Ciblage défini par le super_admin (voir
                        // controller.produits.ts) - un produit retiré du
                        // marketplace n'apparaît plus ici même si une
                        // coopérative en a encore du stock listé.
                        where: { actif_marketplace: true },
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques']
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle']
                    }
                ],
                where: {
                    id: parseInt(idproduit),
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    if (!__dec[0]) return Responder(res, HttpStatusCode.NotFound, "Produit introuvable ou retiré de la vente.")
                    const production = await infosProduction(__dec[0]).catch((e) => { log(e); return null })
                    const prd: any = (__dec[0] as any).__tbl_ecom_produit || {}
                    const emballage = prd.id_emballage ? (await Emballages.findByPk(prd.id_emballage).catch(() => null))?.toJSON() : null
                    const conditionnement = conditionnementProduit(prd, emballage, (__dec[0] as any).__tbl_ecom_unitesmesure)
                    return Responder(res, HttpStatusCode.Ok, { ...__dec[0], production, conditionnement })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    marketplace: async (req: Request, res: Response) => {
        let { page_size, page_number } = req.query as any;
        page_number = page_number ? parseInt(page_number) : 1
        page_size = page_size ? parseInt(page_size) : 100

        try {

            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)


            const offset = (page_number - 1) * page_size;

            Hasproducts.findAll({
                // attributes: ['id', 'qte', 'currency'],
                offset: (offset),
                limit: (page_size),
                include: [
                    {
                        model: Produits,
                        required: true,
                        // Ciblage défini par le super_admin (voir
                        // controller.produits.ts) - un produit retiré du
                        // marketplace n'apparaît plus ici même si une
                        // coopérative en a encore du stock listé.
                        where: { actif_marketplace: true },
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques']
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle']
                    }
                ],
                where: {
                    qte: { [Op.gte]: 0 },
                    // Mise en ligne explicite (voir helper.marketplacepricing.ts
                    // + controller.stocks.ts mettreEnLigne) - une livraison
                    // n'est plus automatiquement visible sur le marketplace.
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __dec })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    addtopanier: async (req: Request, res: Response) => {
        try {

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    deletepanier: async (req: Request, res: Response) => {
        const { idpanier } = req.body
        if (!idpanier) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idpanier !")
        try {

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    validatepanier: async (req: Request, res: Response) => {
        const { idpanier } = req.body
        if (!idpanier) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idpanier !")
        try {

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    searchbykeyword: async (req: Request, res: Response) => {
        const { keyword } = req.params
        const page_number = 1;
        const page_size = 1000;

        try {
            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)

            const offset = ((page_number) - 1) * (page_size);

            Hasproducts.findAll({
                // attributes: ['id', 'qte', 'currency'],
                offset: (offset),
                limit: (page_size),
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques'],
                        where: {
                            actif_marketplace: true,
                            produit: {
                                [Op.like]: `%${keyword}%`
                            }
                        }
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle']
                    }
                ],
                where: {
                    qte: { [Op.gte]: 0 },
                    // Mise en ligne explicite (voir helper.marketplacepricing.ts
                    // + controller.stocks.ts mettreEnLigne) - une livraison
                    // n'est plus automatiquement visible sur le marketplace.
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __dec })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    searchbycooperative: async (req: Request, res: Response) => {
        const { keyword } = req.params
        const page_number = 1;
        const page_size = 1000;

        try {
            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)

            const offset = ((page_number) - 1) * (page_size);

            Hasproducts.findAll({
                // attributes: ['id', 'qte', 'currency'],
                offset: (offset),
                limit: (page_size),
                include: [
                    {
                        model: Produits,
                        required: true,
                        // Ciblage défini par le super_admin (voir
                        // controller.produits.ts) - un produit retiré du
                        // marketplace n'apparaît plus ici même si une
                        // coopérative en a encore du stock listé.
                        where: { actif_marketplace: true },
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques']
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle'],
                        where: {
                            id: parseInt(keyword)
                        }
                    }
                ],
                where: {
                    qte: { [Op.gte]: 0 },
                    // Mise en ligne explicite (voir helper.marketplacepricing.ts
                    // + controller.stocks.ts mettreEnLigne) - une livraison
                    // n'est plus automatiquement visible sur le marketplace.
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __dec })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    searchbyprovince: async (req: Request, res: Response) => {
        const { keyword } = req.params
        const page_number = 1;
        const page_size = 1000;

        try {
            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)

            const offset = ((page_number) - 1) * (page_size);

            Hasproducts.findAll({
                // attributes: ['id', 'qte', 'currency'],
                offset: (offset),
                limit: (page_size),
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques'],
                        where: { actif_marketplace: true },
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle', 'id_province'],
                        where: {
                            id_province: parseInt(keyword)
                        }
                    }
                ],
                where: {
                    qte: { [Op.gte]: 0 },
                    // Mise en ligne explicite (voir helper.marketplacepricing.ts
                    // + controller.stocks.ts mettreEnLigne) - une livraison
                    // n'est plus automatiquement visible sur le marketplace.
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __dec })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    searchbycategory: async (req: Request, res: Response) => {
        const { keyword } = req.params
        const page_number = 1;
        const page_size = 1000;

        try {
            Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
            Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
            Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
            Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }
            Hasproducts.belongsTo(Categories)

            const offset = ((page_number) - 1) * (page_size);

            Hasproducts.findAll({
                // attributes: ['id', 'qte', 'currency'],
                offset: (offset),
                limit: (page_size),
                include: [
                    {
                        model: Produits,
                        required: true,
                        attributes: ['id', 'produit', 'image', 'image2', 'image3', 'description', 'id_category', 'unite_mesure', 'equivalence_kg', 'id_emballage', 'qte_min_commande', 'caracteristiques'],
                        where: {
                            actif_marketplace: true,
                            id_category: parseInt(keyword)
                        }
                    },
                    {
                        model: Categories,
                        required: false,
                    },
                    {
                        model: Unites,
                        required: true,
                        attributes: ['id', 'unity', 'equival_kgs']
                    },
                    {
                        model: Stocks,
                        required: true,
                        attributes: ['id', 'transaction']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                        attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle', 'id_province'],
                    }
                ],
                where: {
                    qte: { [Op.gte]: 0 },
                    // Mise en ligne explicite (voir helper.marketplacepricing.ts
                    // + controller.stocks.ts mettreEnLigne) - une livraison
                    // n'est plus automatiquement visible sur le marketplace.
                    est_en_ligne: true,
                }
            })
                .then(async (rows) => {
                    const __ = []
                    for (let index = 0; index < rows.length; index++) {
                        const { __tbl_ecom_produit, __tbl_ecom_category } = rows[index] as any;
                        if (__tbl_ecom_category !== null) __.push((rows[index]).toJSON())
                        else {
                            const { id_category } = __tbl_ecom_produit;
                            const cat = await Categories.findOne({
                                // raw: true,
                                where: {
                                    id: id_category
                                }
                            })
                            __.push({
                                ...(rows[index]).toJSON(),
                                __tbl_ecom_category: cat?.toJSON()
                            })
                        }
                    }
                    const __dec = await Services.appliquerFraisTransfert({ produits: __ })
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: __dec })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}