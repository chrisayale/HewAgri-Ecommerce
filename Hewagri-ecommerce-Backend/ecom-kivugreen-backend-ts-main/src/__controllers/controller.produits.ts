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
import { Hasproducts } from "../__models/model.hasproducts";
import { Commandes } from "../__models/model.commandes";
import { Op } from "sequelize";
import { Emballages } from "../__models/model.emballages";

const AUCUN_EMBALLAGE = ['', 'null', '0', 'aucun']

/**
 * Conditionnement de vente (vente en gros par emballage) : un produit
 * rattaché à un emballage du catalogue (ex. « Sac bande rouge ») est vendu,
 * stocké et commandé PAR EMBALLAGE ; unite_mesure prend le nom de
 * l'emballage et equivalence_kg son poids net (par défaut la capacité
 * nominale de l'emballage, ajustable selon la densité du produit).
 * Renvoie les champs à enregistrer, ou {} si le conditionnement n'est pas
 * modifié par la requête.
 */
async function resoudreConditionnement(body: any): Promise<{ champs?: any, erreur?: string }> {
    if (body.id_emballage === undefined) return {}
    const brut = String(body.id_emballage).trim().toLowerCase()
    const eq = parseFloat(body.equivalence_kg)
    if (AUCUN_EMBALLAGE.includes(brut)) {
        return { champs: { id_emballage: null, unite_mesure: String(body.unite_mesure || 'kg').trim() || 'kg', equivalence_kg: eq > 0 ? eq : 1 } }
    }
    const e = await Emballages.findByPk(Number(brut))
    if (!e) return { erreur: "Emballage introuvable : choisissez-en un dans le catalogue des emballages." }
    return { champs: { id_emballage: Number(e.id), unite_mesure: e.nom, equivalence_kg: eq > 0 ? eq : Number(e.capacite_kg) } }
}

const METHODES_GESTION_STOCK = ['FIFO', 'FEFO']

// `actif_marketplace`/`actif_production` arrivent en multipart (chaînes
// 'true'/'false') depuis le formulaire admin - jamais de booléen natif.
const toBool = (v: any, defaut: boolean) => v === undefined ? defaut : (v === true || v === 'true' || v === '1')

// Upload d'un champ fichier optionnel ('image'/'image2'/'image3') -
// promisifie ServiceImage.onUploadImage (callback) pour pouvoir gérer les 3
// images d'un produit sans empiler les callbacks. Renvoie undefined si le
// champ n'a pas été envoyé (image2/image3 sont facultatives).
export const uploadProductImage = (req: Request, field: string): Promise<string | undefined> => {
    const files = req.files as any
    if (!files || !files[field]) return Promise.resolve(undefined)
    return new Promise((resolve, reject) => {
        ServiceImage.onUploadImage({
            inputs: { file: req, type: field, saveas: 'as_images' },
            callBack: (err: any, done: any) => {
                log(`On upload Image (${field}) ==> `, done, err)
                if (done && done.code === 200) return resolve(done.data.fullpath)
                return reject(new Error(`Échec de l'upload de l'image '${field}'`))
            }
        })
    })
}

const MAX_CARACTERISTIQUES_LIBRES = 10

// Les champs JSON déclaratifs (caracteristiques) arrivent en chaîne quand le
// body est multipart (express-fileupload) - jamais en JSON natif.
const parseJSONField = (v: any): any => {
    if (typeof v !== 'string') return v
    try { return JSON.parse(v) } catch { return null }
}

const validerCaracteristiques = (c: any): string | null => {
    if (c === undefined || c === null) return null
    if (typeof c !== 'object' || Array.isArray(c)) return "`caracteristiques` doit être un objet !"
    for (const champ of ['variete', 'origine', 'qualite', 'conditionnement', 'conservation']) {
        if (c[champ] !== undefined && typeof c[champ] !== 'string') {
            return `\`caracteristiques.${champ}\` doit être une chaîne !`
        }
    }
    if (c.libres !== undefined) {
        if (!Array.isArray(c.libres)) return "`caracteristiques.libres` doit être un tableau !"
        if (c.libres.length > MAX_CARACTERISTIQUES_LIBRES) return `\`caracteristiques.libres\` ne peut pas dépasser ${MAX_CARACTERISTIQUES_LIBRES} entrées !`
        for (const l of c.libres) {
            if (!l || typeof l.cle !== 'string' || !l.cle.trim() || typeof l.valeur !== 'string' || !l.valeur.trim()) {
                return "chaque entrée de `caracteristiques.libres` doit avoir `cle` et `valeur` non vides !"
            }
        }
    }
    return null
}

const validerChampsProduit = (body: any): string | null => {
    if (body.methode_gestion_stock !== undefined && !METHODES_GESTION_STOCK.includes(body.methode_gestion_stock)) {
        return "`methode_gestion_stock` doit être 'FIFO' ou 'FEFO' !"
    }
    if (body.equivalence_kg !== undefined && !(parseFloat(body.equivalence_kg) > 0)) {
        return "`equivalence_kg` doit être un nombre supérieur à 0 !"
    }
    if (body.qte_min_commande !== undefined && !(parseInt(body.qte_min_commande) >= 1)) {
        return "`qte_min_commande` doit être un entier supérieur ou égal à 1 !"
    }
    const erreurCaracteristiques = validerCaracteristiques(parseJSONField(body.caracteristiques))
    if (erreurCaracteristiques) return erreurCaracteristiques
    return null
}

export const __controllerProduits = {
    add: async (req: Request, res: Response, next: NextFunction) => {
        const { id_unity, id_category, id_souscategory, description, produit, tva, methode_gestion_stock, unite_mesure, equivalence_kg, qte_min_commande } = req.body;
        const { currentuser } = req as any;
        const { __id } = currentuser
        if (!req.files || !(req.files as any)['image']) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the image file for the product !")
        const erreur = validerChampsProduit(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const [image, image2, image3] = await Promise.all([
                uploadProductImage(req, 'image'),
                uploadProductImage(req, 'image2'),
                uploadProductImage(req, 'image3'),
            ])

            const cond = await resoudreConditionnement(req.body)
            if (cond.erreur) return Responder(res, HttpStatusCode.NotAcceptable, cond.erreur)

            const prd = await Produits.create({
                tva: tva ? (tva / 100) : .16,
                produit: capitalizeWords({ text: produit }),
                image,
                image2,
                image3,
                id_unity: parseInt(id_unity),
                id_category: parseInt(id_category),
                description,
                id_souscategory: parseInt(id_souscategory),
                createdby: __id,
                actif_marketplace: toBool(req.body.actif_marketplace, true),
                actif_production: toBool(req.body.actif_production, true),
                methode_gestion_stock: methode_gestion_stock || 'FIFO',
                unite_mesure: unite_mesure || 'kg',
                equivalence_kg: equivalence_kg !== undefined ? parseFloat(equivalence_kg) : 1,
                qte_min_commande: qte_min_commande !== undefined ? parseInt(qte_min_commande) : 1,
                caracteristiques: parseJSONField(req.body.caracteristiques) || undefined,
                ...(cond.champs || {}),
            } as any)

            if (prd instanceof Produits) return Responder(res, HttpStatusCode.Ok, prd)
            else return Responder(res, HttpStatusCode.BadRequest, prd)
        } catch (error) {
            return Responder(res, HttpStatusCode.Conflict, error)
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
        const aDesFichiers = !!req.files && Object.keys(req.files).length > 0
        if (Object.keys(req.body).length <= 0 && !aDesFichiers) return Responder(res, HttpStatusCode.NotAcceptable, "The request of the body should not be empty !")
        const erreur = validerChampsProduit(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const payload: any = { ...req.body }
            if (payload.actif_marketplace !== undefined) payload.actif_marketplace = toBool(payload.actif_marketplace, true)
            if (payload.actif_production !== undefined) payload.actif_production = toBool(payload.actif_production, true)
            if (payload.equivalence_kg !== undefined) payload.equivalence_kg = parseFloat(payload.equivalence_kg)
            if (payload.qte_min_commande !== undefined) payload.qte_min_commande = parseInt(payload.qte_min_commande)
            if (payload.caracteristiques !== undefined) payload.caracteristiques = parseJSONField(payload.caracteristiques)

            const forcer = payload.forcer_unite === true || payload.forcer_unite === 'true'
            delete payload.forcer_unite
            delete payload.id_emballage
            const cond = await resoudreConditionnement(req.body)
            if (cond.erreur) return Responder(res, HttpStatusCode.NotAcceptable, cond.erreur)
            Object.assign(payload, cond.champs || {})

            // Les quantités en stock sont comptées dans l'unité de vente du
            // produit : changer cette unité (kg -> sac de 170 kg…) change leur
            // signification. On exige une confirmation explicite s'il y a du stock.
            const actuel: any = (await Produits.findByPk(idproduit))?.toJSON()
            if (!actuel) return Responder(res, HttpStatusCode.NotFound, "Produit introuvable.")
            const change = (k: string) => payload[k] !== undefined && String(payload[k] ?? '') !== String(actuel[k] ?? '')
            if (!forcer && (change('id_emballage') || change('unite_mesure') || (payload.equivalence_kg !== undefined && Number(payload.equivalence_kg) !== Number(actuel.equivalence_kg)))) {
                const enStock = Number(await Hasproducts.sum('qte', { where: { TblEcomProduitId: idproduit } as any })) || 0
                if (enStock > 0) {
                    return Responder(res, HttpStatusCode.Conflict, {
                        code: 'UNITE_AVEC_STOCK',
                        message: `${enStock.toLocaleString('fr-FR')} ${actuel.unite_mesure || 'unité(s)'} de ce produit sont en stock dans les coopératives. Après le changement, ces quantités seront lues en « ${payload.unite_mesure ?? actuel.unite_mesure} » (${payload.equivalence_kg ?? actuel.equivalence_kg} kg l'unité). Confirmez seulement si le stock est déjà compté dans cette unité ou sera régularisé.`,
                        stock: enStock,
                    })
                }
            }

            if (aDesFichiers) {
                const [image, image2, image3] = await Promise.all([
                    uploadProductImage(req, 'image'),
                    uploadProductImage(req, 'image2'),
                    uploadProductImage(req, 'image3'),
                ])
                if (image) payload.image = image
                if (image2) payload.image2 = image2
                if (image3) payload.image3 = image3
            }

            await Produits.update(payload, { where: { id: idproduit } })
            return Responder(res, HttpStatusCode.Ok, "Item updated successfuly !")
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response, next: NextFunction) => {
        const { idproduit } = req.params;
        if (!idproduit) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idproduit in params !")
        try {
            // FIABILISATION : supprimer un produit encore référencé laissait
            // orphelins le stock des coopératives (Hasproducts) et l'historique
            // des commandes (Commandes.id_produit) - le produit disparaissait du
            // catalogue (soft delete, paranoid:true) sans que ces dépendances
            // soient jamais signalées. Un produit en usage doit être désactivé
            // (actif_marketplace/actif_production via update()), pas supprimé.
            const stockActif = await Hasproducts.findOne({ where: { TblEcomProduitId: idproduit, qte: { [Op.gt]: 0 } } })
            if (stockActif) return Responder(res, HttpStatusCode.Conflict, "Ce produit a encore du stock chez au moins une coopérative : désactivez-le (marketplace/production) au lieu de le supprimer.")

            const commandeExistante = await Commandes.findOne({ where: { id_produit: idproduit } })
            if (commandeExistante) return Responder(res, HttpStatusCode.Conflict, "Ce produit est référencé par au moins une commande existante : désactivez-le au lieu de le supprimer, pour préserver l'historique.")

            const prd = await Produits.destroy({ where: { id: idproduit } })
            if (prd !== 0) return Responder(res, HttpStatusCode.Ok, "Item deleted successfuly !")
            else return Responder(res, HttpStatusCode.NotFound, `Item with ${idproduit} was not found `)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}