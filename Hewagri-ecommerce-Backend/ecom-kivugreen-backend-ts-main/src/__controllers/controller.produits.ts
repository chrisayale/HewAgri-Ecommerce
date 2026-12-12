import { capitalizeWords } from "../__helpers/helper.all";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Produits } from "../__models/model.produits";
import { ServiceImage } from "../__services/services.images";
import { log } from "console";
import { NextFunction, Request, Response } from "express";
import { Categories } from "../__models/model.categories";
import { Souscategories } from "../__models/model.souscategories";
import { Unites } from "../__models/model.unitemesures";

const METHODES_GESTION_STOCK = ['FIFO', 'FEFO']

// `actif_marketplace`/`actif_production` arrivent en multipart (chaînes
// 'true'/'false') depuis le formulaire admin - jamais de booléen natif.
const toBool = (v: any, defaut: boolean) => v === undefined ? defaut : (v === true || v === 'true' || v === '1')

export const __controllerProduits = {
    add: async (req: Request, res: Response, next: NextFunction) => {
        const { id_unity, id_category, id_souscategory, description, produit, tva, methode_gestion_stock } = req.body;
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser
        if (!req.files) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the image file for the product !")
        if (methode_gestion_stock !== undefined && !METHODES_GESTION_STOCK.includes(methode_gestion_stock)) {
            return Responder(res, HttpStatusCode.NotAcceptable, "`methode_gestion_stock` doit être 'FIFO' ou 'FEFO' !")
        }
        try {
            const saveas = 'as_images'
            ServiceImage.onUploadImage({
                inputs: {
                    file: req,
                    type: 'image',
                    saveas
                },
                callBack: (err: any, done: any) => {
                    log("On upload Image ==> ", done, err)
                    if (done) {
                        const { code, message, data } = done;
                        if (code === 200) {
                            const { filename, fullpath: slink } = data
                            Produits.create({
                                tva: tva ? (tva / 100) : .16,
                                produit: capitalizeWords({ text: produit }),
                                image: slink,
                                id_unity: parseInt(id_unity),
                                id_category: parseInt(id_category),
                                description,
                                id_souscategory: parseInt(id_souscategory),
                                createdby: __id,
                                actif_marketplace: toBool(req.body.actif_marketplace, true),
                                actif_production: toBool(req.body.actif_production, true),
                                methode_gestion_stock: methode_gestion_stock || 'FIFO',
                            } as any)
                                .then(prd => {
                                    if (prd instanceof Produits) return Responder(res, HttpStatusCode.Ok, prd)
                                    else return Responder(res, HttpStatusCode.BadRequest, prd)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.Conflict, err)
                                })
                            return false
                            ServiceImage.onRemoveBGFromImage({
                                inputs: {
                                    ...data,
                                    saveas,
                                    directory: saveas
                                },
                                callBack: (er: any, success: any) => {
                                    log("On remove Bg ==> ", success, er)
                                    if (success) {
                                        const { code, message, data } = success;
                                        if (code === 200) {
                                            const { filename, path } = data
                                            Produits.create({
                                                tva: (tva / 100),
                                                produit: capitalizeWords({ text: produit }),
                                                image: path,
                                                id_unity: parseInt(id_unity),
                                                id_category: parseInt(id_category),
                                                description,
                                                id_souscategory: parseInt(id_souscategory),
                                                createdby: __id
                                            })
                                                .then(prd => {
                                                    if (prd instanceof Produits) return Responder(res, HttpStatusCode.Ok, prd)
                                                    else return Responder(res, HttpStatusCode.BadRequest, prd)
                                                })
                                                .catch(err => {
                                                    return Responder(res, HttpStatusCode.Conflict, err)
                                                })
                                        } else {
                                            return Responder(res, HttpStatusCode.BadRequest, "Failed to remove bg to the file sorry !")
                                        }
                                    } else {
                                        return Responder(res, HttpStatusCode.BadRequest, er)
                                    }
                                }
                            })
                        } else {
                            return Responder(res, HttpStatusCode.BadRequest, "Failed to upload product !")
                        }
                    } else {
                        return Responder(res, HttpStatusCode.BadRequest, "Bad request was sent into procedur !")
                    }
                }
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    // `?scope=production` (utilisé par l'écran d'enregistrement de production,
    // voir Appro.jsx côté POS mobile) ne renvoie que les produits que le
    // super_admin a marqués actif_production - sans ce paramètre, la liste
    // reste complète (utilisée par l'administration pour la gestion).
    list: async (req: Request, res: Response, next: NextFunction) => {
        const { scope } = req.query as any
        try {
            Produits.belongsTo(Categories, { foreignKey: "id_category" })
            Produits.belongsTo(Souscategories, { foreignKey: "id_souscategory" })
            Produits.belongsTo(Unites, { foreignKey: "id_unity" })
            Produits.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: scope === 'production' ? { actif_production: true } : {},
                include: [
                    {
                        model: Unites,
                        required: true
                    },
                    {
                        model: Categories,
                        required: true
                    },
                    {
                        model: Souscategories,
                        required: false
                    }
                ]
            })
                .then(({ count, rows }) => Responder(res, HttpStatusCode.Ok, { count, rows }))
                .catch(err => Responder(res, HttpStatusCode.BadRequest, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response, next: NextFunction) => {
        const { idproduit } = req.params;
        if (!idproduit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idproduit in params !")
        if (Object.keys(req.body).length <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "The request of the body should not be empty !")
        if (req.body.methode_gestion_stock !== undefined && !METHODES_GESTION_STOCK.includes(req.body.methode_gestion_stock)) {
            return Responder(res, HttpStatusCode.NotAcceptable, "`methode_gestion_stock` doit être 'FIFO' ou 'FEFO' !")
        }
        try {
            const payload = { ...req.body }
            if (payload.actif_marketplace !== undefined) payload.actif_marketplace = toBool(payload.actif_marketplace, true)
            if (payload.actif_production !== undefined) payload.actif_production = toBool(payload.actif_production, true)
            Produits.update(payload, {
                where: {
                    id: idproduit
                }
            })
                .then(prd => {
                    return Responder(res, HttpStatusCode.Ok, "Item updated successfuly !")
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response, next: NextFunction) => {
        const { idproduit } = req.params;
        if (!idproduit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idproduit in params !")
        try {
            Produits.destroy({
                where: {
                    id: idproduit
                }
            })
                .then(prd => {
                    if (prd !== 0)
                        return Responder(res, HttpStatusCode.Ok, "Item updated successfuly !")
                    else return Responder(res, HttpStatusCode.NotFound, `Item with ${idproduit} was not found `)
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}