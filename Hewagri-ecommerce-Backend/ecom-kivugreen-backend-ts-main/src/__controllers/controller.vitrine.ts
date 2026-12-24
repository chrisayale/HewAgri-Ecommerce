/**
 * Partenaires sur l'e-commerce : l'administration choisit lesquels sont visibles
 * et ce qui est montré. Règles : helper.vitrine.ts.
 */
import { Request, Response } from 'express'
import { log } from 'console'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { generateFilename } from '../__helpers/helper.random'
import { GENRES_VITRINE, GenreVitrine, Source, normaliserVitrine, raisonNonAffichable, trier, vuePublique } from '../__helpers/helper.vitrine'
import { Banks } from '../__models/model.banks'
import { Partenaires } from '../__models/model.partenaires'
import { VitrinePartenaires } from '../__models/model.vitrine'

const DOSSIER_IMAGES = 'src/__assets/as_assets'
const moi = (req: Request) => Number((req as any).currentuser?.__id) || null
const echec = (res: Response, error: any, message: string) => { log(error?.message || error); return Responder(res, HttpStatusCode.InternalServerError, message) }
const supprimerLogo = (chemin?: string | null) => { if (chemin) fs.unlink(path.join(DOSSIER_IMAGES, path.basename(chemin)), () => { }) }

/** Fiches d'origine non supprimées, sous une forme commune. */
async function sources(genre: GenreVitrine, where: any): Promise<Source[]> {
    const rows: any[] = genre === 'banque'
        ? await Banks.findAll({ where, attributes: ['id', 'bank', 'statut', 'description'], raw: true })
        : await Partenaires.findAll({ where, attributes: ['id', 'nom', 'type', 'statut', 'description'], raw: true })
    return rows.map((r) => ({ id: r.id, nom: genre === 'banque' ? r.bank : r.nom, type: genre === 'banque' ? 'Banque' : r.type || 'Partenaire', statut: r.statut, description: r.description || null }))
}
const vueAdmin = (genre: GenreVitrine, s: Source, v: any) => {
    const blocage = raisonNonAffichable(s, v)
    return {
        cle: `${genre}-${s.id}`, genre, id: s.id, nom: s.nom, type: s.type, statut: s.statut, description: s.description,
        en_ligne: Boolean(v?.en_ligne), visible: Boolean(v?.en_ligne) && !blocage, blocage, logo: v?.logo ?? null, nom_affiche: v?.nom_affiche ?? null,
        presentation: v?.presentation ?? null, site_web: v?.site_web ?? null, phone_public: v?.phone_public ?? null, email_public: v?.email_public ?? null, adresse: v?.adresse ?? null, position: v?.position ?? null,
    }
}
async function trouver(req: Request): Promise<{ genre: GenreVitrine, source: Source, vitrine: any } | null> {
    const genre = req.params.genre as GenreVitrine, id = Number(req.params.id)
    if (!GENRES_VITRINE.includes(genre) || !Number.isInteger(id) || id < 1) return null
    const [source] = await sources(genre, { id })
    return source ? { genre, source, vitrine: await VitrinePartenaires.findOne({ where: { genre, id_source: id } }) } : null
}

export const __controllerVitrine = {
    /** Public : seulement les partenaires mis en ligne, actifs et avec un logo. */
    enLigne: async (_req: Request, res: Response) => {
        try {
            const vitrines = (await VitrinePartenaires.findAll({ where: { en_ligne: true }, raw: true })) as any[]
            const parGenre = await Promise.all(GENRES_VITRINE.map(async (genre) => {
                const v = vitrines.filter((x) => x.genre === genre)
                if (!v.length) return []
                const fiches = new Map((await sources(genre, { id: v.map((x) => x.id_source), statut: 'active' })).map((s) => [s.id, s]))
                return v.filter((x) => !raisonNonAffichable(fiches.get(x.id_source), x)).map((x) => ({ position: x.position, nom: x.nom_affiche || '', vue: vuePublique(genre, fiches.get(x.id_source)!, x) }))
            }))
            return Responder(res, HttpStatusCode.Ok, trier(parGenre.flat()).map((x) => x.vue))
        } catch (error) { return echec(res, error, 'Les partenaires ne peuvent pas être chargés.') }
    },

    adminListe: async (_req: Request, res: Response) => {
        try {
            const [vitrines, ...listes] = await Promise.all([VitrinePartenaires.findAll({ raw: true }) as Promise<any[]>, ...GENRES_VITRINE.map((g) => sources(g, {}))])
            const parCle = new Map(vitrines.map((v) => [`${v.genre}-${v.id_source}`, v]))
            return Responder(res, HttpStatusCode.Ok, trier(GENRES_VITRINE.flatMap((g, i) => listes[i].map((s) => vueAdmin(g, s, parCle.get(`${g}-${s.id}`))))))
        } catch (error) { return echec(res, error, 'Les partenaires ne peuvent pas être chargés.') }
    },

    /** Contenu affiché, avec le logo (champ `logo`) s'il est fourni. Ne met rien en ligne. */
    adminEnregistrer: async (req: Request, res: Response) => {
        let nouveau: string | null = null
        try {
            const t = await trouver(req)
            if (!t) return Responder(res, HttpStatusCode.NotFound, 'Partenaire introuvable.')
            const { erreur, champs } = normaliserVitrine(req.body)
            if (!champs) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
            const fichier = (req as any).files?.logo
            if (Array.isArray(fichier)) return Responder(res, HttpStatusCode.NotAcceptable, 'Choisissez un seul logo.')
            if (fichier) {
                const nom = generateFilename({ prefix: 'partenaire', tempname: 'logo.png' })
                try {
                    // Le contenu est relu et réécrit : l'extension annoncée ne suffit pas. PNG : garde la transparence.
                    const image = sharp(fichier.data)
                    if (!['jpeg', 'png', 'webp'].includes((await image.metadata()).format || '')) throw new Error('format de logo refusé')
                    await image.rotate().resize(600, 300, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toFile(path.join(DOSSIER_IMAGES, nom))
                } catch (error: any) {
                    log(error?.message)
                    return Responder(res, HttpStatusCode.NotAcceptable, "Ce logo n'est pas lisible. Choisissez une image PNG, JPG ou WebP.")
                }
                nouveau = `__assets/as_assets/${nom}`
            }
            const ancien = t.vitrine?.get('logo')
            const [v] = t.vitrine ? [t.vitrine] : await VitrinePartenaires.findOrCreate({ where: { genre: t.genre, id_source: t.source.id } })
            await v.update({ ...champs, ...(nouveau ? { logo: nouveau } : {}), modifie_par: moi(req) })
            if (nouveau) supprimerLogo(ancien)
            return Responder(res, HttpStatusCode.Ok, vueAdmin(t.genre, t.source, v.toJSON()))
        } catch (error) {
            supprimerLogo(nouveau)
            return echec(res, error, "La fiche n'a pas pu être enregistrée.")
        }
    },

    adminVisibilite: async (req: Request, res: Response) => {
        const en_ligne = req.body?.en_ligne
        if (typeof en_ligne !== 'boolean') return Responder(res, HttpStatusCode.NotAcceptable, 'Indiquez si le partenaire est visible.')
        try {
            const t = await trouver(req)
            if (!t) return Responder(res, HttpStatusCode.NotFound, 'Partenaire introuvable.')
            const blocage = raisonNonAffichable(t.source, t.vitrine?.toJSON())
            if (en_ligne && blocage) return Responder(res, HttpStatusCode.NotAcceptable, blocage)
            if (t.vitrine) await t.vitrine.update({ en_ligne, modifie_par: moi(req) })
            return Responder(res, HttpStatusCode.Ok, vueAdmin(t.genre, t.source, t.vitrine?.toJSON()))
        } catch (error) { return echec(res, error, "La visibilité n'a pas pu être modifiée.") }
    },
}
