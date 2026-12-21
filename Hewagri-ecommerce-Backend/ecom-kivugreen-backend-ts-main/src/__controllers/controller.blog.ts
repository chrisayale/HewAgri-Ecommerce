import { Request, Response } from "express";
import { Op } from "sequelize";
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { CATEGORIES_BLOG, normaliserArticle, slugifier, slugLibre, tempsLecture } from "../__helpers/helper.blog";
import { ArticlesBlog } from "../__models/model.blog";
import { Services } from "../__services/serives.all";
import { uploadProductImage } from "./controller.produits";

const MIMES_IMAGE = ['image/jpeg', 'image/png', 'image/webp']

const imageInvalide = (req: Request): boolean => {
    const f = (req.files as any)?.image
    return !!f && !MIMES_IMAGE.includes((Array.isArray(f) ? f[0] : f)?.mimetype)
}

const enrichir = (a: any) => ({
    ...a,
    categorie_libelle: CATEGORIES_BLOG[a.categorie] || a.categorie,
    ...(a.contenu !== undefined ? { temps_lecture: tempsLecture(a.contenu) } : {}),
})

const audit = (req: Request, id: number, action: string, avant: any, apres: any) => {
    const { currentuser } = req as any
    Services.enregistrerAudit({ entite: 'blog_articles', id_entite: id, action, acteur_id: currentuser?.__id, avant, apres, contexte: 'Blog e-commerce' })
}

/** Adresse libre pour ce titre (les articles supprimés gardent la leur). */
const adresseLibre = async (titre: string, saufId?: number): Promise<string> => {
    const base = slugifier(titre)
    const pris = await ArticlesBlog.findAll({
        where: { slug: { [Op.like]: `${base}%` }, ...(saufId ? { id: { [Op.ne]: saufId } } : {}) },
        attributes: ['slug'], paranoid: false,
    })
    return slugLibre(base, pris.map((p) => String(p.slug)))
}

/** Visible du public : publié, à une date déjà passée. */
const publie = (): any => ({ statut: 'publie', publie_le: { [Op.lte]: new Date() } })
const SANS_CONTENU = { exclude: ['contenu', 'createdby', 'deletedAt'] }

/** Blog de l'e-commerce : lecture publique, rédaction par l'admin plateforme. */
export const __controllerBlog = {
    // Public : liste des articles publiés, par catégorie, page par page.
    listePublique: async (req: Request, res: Response) => {
        const categorie = String(req.query.categorie || '')
        const q = String(req.query.q || '').trim().slice(0, 80)
        const taille = Math.min(30, Math.max(1, parseInt(String(req.query.taille || '9'), 10) || 9))
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
        try {
            const where: any = publie()
            if (CATEGORIES_BLOG[categorie]) where.categorie = categorie
            if (q) where[Op.or] = [{ titre: { [Op.like]: `%${q}%` } }, { resume: { [Op.like]: `%${q}%` } }]
            const { rows, count } = await ArticlesBlog.findAndCountAll({
                where, attributes: SANS_CONTENU, order: [['publie_le', 'DESC'], ['id', 'DESC']],
                limit: taille, offset: (page - 1) * taille,
            })
            return Responder(res, HttpStatusCode.Ok, {
                categories: CATEGORIES_BLOG, count, page, pages: Math.max(1, Math.ceil(count / taille)),
                rows: rows.map((r) => enrichir(r.toJSON())),
            })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les articles.")
        }
    },

    // Public : un article publié, avec jusqu'à 3 articles de la même catégorie.
    detailPublique: async (req: Request, res: Response) => {
        const slug = String(req.params.slug || '').slice(0, 120)
        try {
            const a = await ArticlesBlog.findOne({ where: { slug, ...publie() }, attributes: { exclude: ['createdby', 'deletedAt'] } })
            if (!a) return Responder(res, HttpStatusCode.NotFound, "Article introuvable.")
            const suggestions = await ArticlesBlog.findAll({
                where: { categorie: a.categorie, id: { [Op.ne]: a.id }, ...publie() },
                attributes: SANS_CONTENU, order: [['publie_le', 'DESC']], limit: 3,
            })
            return Responder(res, HttpStatusCode.Ok, { ...enrichir(a.toJSON()), suggestions: suggestions.map((s) => enrichir(s.toJSON())) })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger l'article.")
        }
    },

    // Admin : tous les articles, brouillons compris.
    listeAdmin: async (_req: Request, res: Response) => {
        try {
            const rows = await ArticlesBlog.findAll({ order: [['updatedAt', 'DESC']] })
            return Responder(res, HttpStatusCode.Ok, { categories: CATEGORIES_BLOG, rows: rows.map((r) => enrichir(r.toJSON())) })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les articles.")
        }
    },

    ajouter: async (req: Request, res: Response) => {
        const { article, erreur } = normaliserArticle(req.body)
        if (erreur || !article) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        if (imageInvalide(req)) return Responder(res, HttpStatusCode.NotAcceptable, "Image : formats acceptés JPG, PNG ou WEBP.")
        try {
            const image = await uploadProductImage(req, 'image')
            const cree = await ArticlesBlog.create({
                ...article,
                slug: await adresseLibre(article.titre),
                image: image || null,
                publie_le: article.statut === 'publie' ? new Date() : null,
                createdby: (req as any).currentuser?.__id,
            })
            audit(req, Number(cree.id), 'creation', null, cree.toJSON())
            return Responder(res, HttpStatusCode.Ok, enrichir(cree.toJSON()))
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible d'enregistrer l'article.")
        }
    },

    /**
     * L'adresse (slug) d'un article déjà publié ne change plus, même si son
     * titre change : les liens partagés restent valables.
     */
    modifier: async (req: Request, res: Response) => {
        const id = Number(req.params.id)
        const { article, erreur } = normaliserArticle(req.body)
        if (erreur || !article) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        if (imageInvalide(req)) return Responder(res, HttpStatusCode.NotAcceptable, "Image : formats acceptés JPG, PNG ou WEBP.")
        try {
            const a = await ArticlesBlog.findByPk(id)
            if (!a) return Responder(res, HttpStatusCode.NotFound, "Article introuvable.")
            const avant = a.toJSON()
            const image = await uploadProductImage(req, 'image')
            const retirerImage = String(req.body?.retirer_image || '') === 'true'
            const slug = !avant.publie_le && avant.titre !== article.titre ? await adresseLibre(article.titre, id) : avant.slug
            await a.update({
                ...article,
                slug,
                ...(image ? { image } : retirerImage ? { image: null } : {}),
                // Date de première publication ; repasser en brouillon la conserve.
                publie_le: article.statut === 'publie' && !avant.publie_le ? new Date() : avant.publie_le,
            })
            audit(req, id, 'modification', avant, a.toJSON())
            return Responder(res, HttpStatusCode.Ok, enrichir(a.toJSON()))
        } catch (err) {
            log(err)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de modifier l'article.")
        }
    },

    supprimer: async (req: Request, res: Response) => {
        const id = Number(req.params.id)
        try {
            const a = await ArticlesBlog.findByPk(id)
            if (!a) return Responder(res, HttpStatusCode.NotFound, "Article introuvable.")
            const avant = a.toJSON()
            await a.destroy()
            audit(req, id, 'suppression', avant, null)
            return Responder(res, HttpStatusCode.Ok, "Article supprimé.")
        } catch (err) {
            log(err)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de supprimer l'article.")
        }
    },
}
