import { Request, Response } from "express";
import { Op } from "sequelize";
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { dimensionsEmballage, normaliserEmballage, TYPES_EMBALLAGE } from "../__helpers/helper.emballage";
import { Emballages } from "../__models/model.emballages";
import { Produits } from "../__models/model.produits";
import { Services } from "../__services/serives.all";
import { uploadProductImage } from "./controller.produits";

const MIMES_IMAGE = ['image/jpeg', 'image/png', 'image/webp']

const imageInvalide = (req: Request): boolean => {
    const f = (req.files as any)?.image
    return !!f && !MIMES_IMAGE.includes((Array.isArray(f) ? f[0] : f)?.mimetype)
}

const enrichir = (e: any) => ({ ...e, dimensions: dimensionsEmballage(e), type_libelle: TYPES_EMBALLAGE[e.type] || e.type })

const audit = (req: Request, id: number, action: string, avant: any, apres: any) => {
    const { currentuser } = req as any
    Services.enregistrerAudit({ entite: 'emballages', id_entite: id, action, acteur_id: currentuser?.__id, avant, apres, contexte: 'Catalogue emballages' })
}

/**
 * Contenance réelle de chaque emballage selon le produit (Produits.equivalence_kg) :
 * un même sac bande rouge contient 170 kg de pommes de terre ou 200 kg de haricots.
 */
async function contenancesParEmballage(marketplaceSeulement: boolean) {
    const prods = (await Produits.findAll({
        where: { id_emballage: { [Op.ne]: null }, ...(marketplaceSeulement ? { actif_marketplace: true } : {}) } as any,
        attributes: ['id', 'produit', 'id_emballage', 'equivalence_kg'], order: [['produit', 'ASC']],
    })).map((p) => p.toJSON() as any)
    const m = new Map<number, { id: number, produit: string, kg: number }[]>()
    for (const p of prods) m.set(Number(p.id_emballage), [...(m.get(Number(p.id_emballage)) || []), { id: p.id, produit: p.produit, kg: Number(p.equivalence_kg) || 0 }])
    return m
}

const nomDejaPris = async (nom: string, saufId?: number) =>
    Emballages.findOne({ where: { nom, ...(saufId ? { id: { [Op.ne]: saufId } } : {}) } })

/** Catalogue des emballages de vente en gros (sacs à bande, caisses…). */
export const __controllerEmballages = {
    // Public : fiche technique e-commerce, POS, formulaire produit.
    listePublique: async (_req: Request, res: Response) => {
        try {
            const rows = await Emballages.findAll({ where: { actif: true }, order: [['ordre', 'ASC'], ['nom', 'ASC']] })
            const contenances = await contenancesParEmballage(true)
            return Responder(res, HttpStatusCode.Ok, { types: TYPES_EMBALLAGE, rows: rows.map((r) => ({ ...enrichir(r.toJSON()), produits: contenances.get(Number(r.id)) || [] })) })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les emballages.")
        }
    },

    listeAdmin: async (_req: Request, res: Response) => {
        try {
            const [rows, contenances] = await Promise.all([
                Emballages.findAll({ order: [['ordre', 'ASC'], ['nom', 'ASC']] }),
                contenancesParEmballage(false),
            ])
            return Responder(res, HttpStatusCode.Ok, {
                types: TYPES_EMBALLAGE,
                rows: rows.map((r) => {
                    const produits = contenances.get(Number(r.id)) || []
                    return { ...enrichir(r.toJSON()), nb_produits: produits.length, produits }
                }),
            })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les emballages.")
        }
    },

    ajouter: async (req: Request, res: Response) => {
        const { emballage, erreur } = normaliserEmballage(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        if (imageInvalide(req)) return Responder(res, HttpStatusCode.NotAcceptable, "Image : formats acceptés JPG, PNG ou WEBP.")
        try {
            if (await nomDejaPris(emballage.nom)) return Responder(res, HttpStatusCode.Conflict, `L'emballage « ${emballage.nom} » existe déjà.`)
            const image = await uploadProductImage(req, 'image')
            const cree = await Emballages.create({ ...emballage, image: image || null, createdby: (req as any).currentuser?.__id })
            audit(req, Number(cree.id), 'creation', null, cree.toJSON())
            return Responder(res, HttpStatusCode.Ok, enrichir(cree.toJSON()))
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible d'enregistrer l'emballage.")
        }
    },

    /**
     * La capacité modifiée ici ne change PAS le poids net des produits déjà
     * rattachés (Produits.equivalence_kg) : il reste propre à chaque produit.
     */
    modifier: async (req: Request, res: Response) => {
        const id = Number(req.params.id)
        const { emballage, erreur } = normaliserEmballage(req.body)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        if (imageInvalide(req)) return Responder(res, HttpStatusCode.NotAcceptable, "Image : formats acceptés JPG, PNG ou WEBP.")
        try {
            const e = await Emballages.findByPk(id)
            if (!e) return Responder(res, HttpStatusCode.NotFound, "Emballage introuvable.")
            if (await nomDejaPris(emballage.nom, id)) return Responder(res, HttpStatusCode.Conflict, `L'emballage « ${emballage.nom} » existe déjà.`)
            const avant = e.toJSON()
            const image = await uploadProductImage(req, 'image')
            await e.update({ ...emballage, ...(image ? { image } : {}) })
            // Le libellé de vente des produits suit le nom de l'emballage.
            if (avant.nom !== emballage.nom) await Produits.update({ unite_mesure: emballage.nom } as any, { where: { id_emballage: id } as any })
            audit(req, id, 'modification', avant, e.toJSON())
            return Responder(res, HttpStatusCode.Ok, enrichir(e.toJSON()))
        } catch (err) {
            log(err)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de modifier l'emballage.")
        }
    },

    supprimer: async (req: Request, res: Response) => {
        const id = Number(req.params.id)
        try {
            const e = await Emballages.findByPk(id)
            if (!e) return Responder(res, HttpStatusCode.NotFound, "Emballage introuvable.")
            const n = await Produits.count({ where: { id_emballage: id } as any })
            if (n > 0) return Responder(res, HttpStatusCode.Conflict, `Emballage utilisé par ${n} produit(s) : changez d'abord leur conditionnement, ou désactivez-le.`)
            const avant = e.toJSON()
            await e.destroy()
            audit(req, id, 'suppression', avant, null)
            return Responder(res, HttpStatusCode.Ok, "Emballage supprimé.")
        } catch (err) {
            log(err)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de supprimer l'emballage.")
        }
    },
}
