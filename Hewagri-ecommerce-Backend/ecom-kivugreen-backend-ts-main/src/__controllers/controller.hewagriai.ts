/**
 * HewAgri AI : diagnostic des plantes et des volailles à partir d'une photo ou
 * d'une vidéo (projet HewAgri-Detect-main, repris dans ce backend).
 *  - visiteurs : disponibilité du service, annuaire et traitements validés ;
 *  - compte connecté : ses analyses, ses questions, ses propositions de fiches ;
 *  - administration : validation des fiches, suivi de l'utilisation.
 * L'analyse dure jusqu'à une minute ou deux : elle est lancée en arrière-plan et la
 * page interroge /analyses/:id. Règles : helper.hewagriai.ts ; modèle : service.hewagriai.ts.
 */
import { Request, Response } from 'express'
import { col, fn, Op } from 'sequelize'
import { log } from 'console'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { generateFilename } from '../__helpers/helper.random'
import { lireObjetJSON } from '../__helpers/helper.annonces'
import {
    CATEGORIES_TRAITEMENT, DUREE_MAX_ANALYSE_MS, MAX_PHOTO, MAX_QUESTIONS_PAR_DIAGNOSTIC, MAX_VIDEO, TYPES_EXPERT, catalogueUtile, limitesIA, normaliserDemande,
    normaliserExpert, normaliserTraitement, statutDiagnostic, texteDiagnostic, texteQuestion, typeVideo, Rapport,
} from '../__helpers/helper.hewagriai'
import { DiagnosticsIA, ExpertsIA, QuestionsIA, TraitementsIA } from '../__models/model.hewagriai'
import { ErreurIA, analyserMedia, enregistrerCle, etatCle, iaDisponible, modeleIA, repondreQuestion, retirerCle } from '../__services/service.hewagriai'

const DOSSIER_IMAGES = 'src/__assets/as_assets'
const FERME = "HewAgri AI n'est pas encore ouvert. Revenez bientôt."
/** Une analyse à la fois par compte, quelques-unes en tout : la mémoire du serveur est limitée. */
const enCours = new Set<number>()
const MAX_SIMULTANEES = 4

const moi = (req: Request) => Number((req as any).currentuser?.__id) || 0
const entier = (v: any) => { const x = Number(v); return Number.isInteger(x) && x > 0 ? x : 0 }
const echec = (res: Response, error: any, message: string) => { log(error?.message || error); return Responder(res, HttpStatusCode.InternalServerError, message) }
const depuisHier = () => ({ [Op.gte]: new Date(Date.now() - 24 * 3600 * 1000) })
const supprimerImage = (chemin?: string | null) => { if (chemin) fs.unlink(path.join(DOSSIER_IMAGES, path.basename(chemin)), () => { }) }
const oublierTemporaires = (req: Request) => Object.values((req as any).files || {}).flat().forEach((f: any) => { if (f?.tempFilePath) fs.unlink(f.tempFilePath, () => { }) })

const diagnosticVue = (d: any, complet = false) => ({
    id: d.id, media: d.media, image: d.image, domaine: d.domaine, espece_indiquee: d.espece_indiquee, notes: d.notes, statut: statutDiagnostic(d),
    erreur: statutDiagnostic(d) === 'echoue' ? d.erreur || "L'analyse a été interrompue. Relancez-la." : null,
    diagnostic: d.diagnostic, etat: d.etat, urgence: d.urgence, categorie: d.categorie, createdAt: d.createdAt,
    ...(complet ? { rapport: d.statut === 'termine' ? lireObjetJSON(d.rapport) : null } : {}),
})
const nombreOuNull = (v: any) => (v === null || v === undefined ? null : Number(v))
const expertVue = (e: any) => ({
    id: e.id, type: e.type, libelle_type: (TYPES_EXPERT as any)[e.type] || e.type, nom: e.nom, organisation: e.organisation, phone: e.phone, email: e.email, adresse: e.adresse,
    gps_latitude: nombreOuNull(e.gps_latitude), gps_longitude: nombreOuNull(e.gps_longitude), specialites: e.specialites, horaires: e.horaires,
})
const traitementVue = (t: any) => ({
    id: t.id, nom: t.nom, categorie: t.categorie, libelle_categorie: (CATEGORIES_TRAITEMENT as any)[t.categorie] || t.categorie, matiere_active: t.matiere_active, cibles: t.cibles, mode_emploi: t.mode_emploi,
    precautions: t.precautions, conditionnement: t.conditionnement, fabricant: t.fabricant, homologation: t.homologation, conservation: t.conservation, id_expert: t.id_expert, en_stock: Boolean(t.en_stock),
})
const GENRES: Record<string, { modele: any, normaliser: (b: any) => { erreur?: string, champs?: Record<string, any> }, vue: (x: any) => any }> = {
    experts: { modele: ExpertsIA, normaliser: normaliserExpert, vue: expertVue },
    traitements: { modele: TraitementsIA, normaliser: normaliserTraitement, vue: traitementVue },
}
const suivi = (x: any) => ({ statut: x.statut, motif_rejet: x.motif_rejet, createdAt: x.createdAt })

const monDiagnostic = (req: Request) => DiagnosticsIA.findOne({ where: { id: entier(req.params.id), id_user: moi(req), masque: false } })
const validees = async () => {
    const [experts, traitements] = await Promise.all([ExpertsIA, TraitementsIA].map((m) => m.findAll({ where: { statut: 'validee' }, order: [['nom', 'ASC']], limit: 1000, raw: true })))
    return { experts: experts as any[], traitements: traitements as any[] }
}

/** Point de vente d'un traitement : une fiche validée, ou une fiche du même compte. */
async function pointDeVenteValide(id: number | null, compte: number | null) {
    if (!id) return true
    const e = (await ExpertsIA.findOne({ where: { id }, raw: true })) as any
    return Boolean(e && e.statut !== 'rejetee' && (e.statut === 'validee' || compte === null || e.propose_par === compte))
}

async function conclureAnalyse(id: number, compte: number, entree: { photo?: Buffer, video?: { chemin: string, mime: string }, domaine: string, espece: string | null, notes: string | null }) {
    const debut = Date.now()
    try {
        const catalogue = catalogueUtile((await validees()).traitements, entree.domaine)
        const texte = texteDiagnostic({ domaine: entree.domaine, video: Boolean(entree.video), espece: entree.espece, notes: entree.notes, catalogue })
        const { rapport, usage } = await analyserMedia({ photo: entree.photo, video: entree.video, texte, catalogue })
        await DiagnosticsIA.update({
            statut: 'termine', rapport, categorie: rapport.categorie, diagnostic: rapport.diagnostic, etat: rapport.etat, urgence: rapport.urgence,
            modele: usage.modele, jetons_entree: usage.entree, jetons_sortie: usage.sortie, duree_ms: Date.now() - debut,
        }, { where: { id } })
    } catch (error: any) {
        if (!(error instanceof ErreurIA)) log('HewAgri AI : analyse échouée', error?.message)
        await DiagnosticsIA.update({ statut: 'echoue', erreur: error instanceof ErreurIA ? error.message : "L'analyse n'a pas abouti. Réessayez.", modele: modeleIA(), duree_ms: Date.now() - debut }, { where: { id } }).catch((e) => log(e?.message))
    } finally {
        enCours.delete(compte)
        if (entree.video) fs.unlink(entree.video.chemin, () => { })
    }
}

/** Compte technique des photos WhatsApp envoyées par un numéro sans compte : personne ne peut s'y connecter. */
const SANS_COMPTE = -1
/**
 * Diagnostic d'une photo reçue par l'assistant WhatsApp : mêmes plafonds que le site. Avec un compte,
 * l'analyse rejoint son historique ; sans compte, la photo n'est pas gardée.
 */
export async function diagnostiquerPhoto({ compte, source, notes }: { compte: number | null, source: Buffer, notes: string }): Promise<{ erreur: string } | { rapport: Rapport }> {
    const cle = compte || SANS_COMPTE - enCours.size - Math.floor(Math.random() * 1e9), L = limitesIA()
    if (compte && enCours.has(compte)) return { erreur: 'Une analyse est déjà en cours. Attendez son résultat.' }
    if (enCours.size >= MAX_SIMULTANEES) return { erreur: "Beaucoup d'analyses sont en cours. Renvoyez votre photo dans une minute." }
    enCours.add(cle)
    let image: string | null = null
    try {
        const [miennes, toutes] = await Promise.all([
            compte ? DiagnosticsIA.count({ where: { id_user: compte, statut: { [Op.ne]: 'echoue' }, createdAt: depuisHier() } as any }) : 0,
            DiagnosticsIA.count({ where: { createdAt: depuisHier() } as any }),
        ])
        if (miennes >= L.analyses_compte) return { erreur: `Vous avez utilisé vos ${L.analyses_compte} analyses des dernières 24 heures. Réessayez plus tard.` }
        if (toutes >= L.analyses_total) return { erreur: "HewAgri AI a atteint son nombre d'analyses pour aujourd'hui. Réessayez plus tard." }
        const photo = await sharp(source).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer().catch(() => null)
        if (!photo) return { erreur: "Cette photo n'est pas lisible. Envoyez-en une autre." }
        if (compte) {
            const nom = generateFilename({ prefix: 'ia', tempname: 'photo.jpg' })
            await fs.promises.writeFile(path.join(DOSSIER_IMAGES, nom), photo)
            image = `__assets/as_assets/${nom}`
        }
        const demande = normaliserDemande({ notes })
        const d = (await DiagnosticsIA.create({ id_user: compte || SANS_COMPTE, media: 'photo', image, ...demande, statut: 'en_cours' })).toJSON() as any
        image = null
        await conclureAnalyse(d.id, cle, { photo, domaine: demande.domaine, espece: null, notes: demande.notes })
        const fini = (await DiagnosticsIA.findOne({ where: { id: d.id }, raw: true })) as any
        return fini?.statut === 'termine' ? { rapport: lireObjetJSON(fini.rapport) as Rapport } : { erreur: fini?.erreur || "L'analyse n'a pas abouti. Renvoyez votre photo." }
    } finally { enCours.delete(cle); supprimerImage(image) }
}

export const __controllerHewagriAI = {
    /* ---------------------------- Visiteurs ---------------------------- */

    etat: async (_req: Request, res: Response) => Responder(res, HttpStatusCode.Ok, { disponible: await iaDisponible(), max_video_mo: MAX_VIDEO / 1024 / 1024, analyses_par_jour: limitesIA().analyses_compte }),

    fiches: async (_req: Request, res: Response) => {
        try {
            const { experts, traitements } = await validees()
            const connus = new Set(experts.map((e) => e.id))
            return Responder(res, HttpStatusCode.Ok, { experts: experts.map(expertVue), traitements: traitements.map((t) => ({ ...traitementVue(t), id_expert: connus.has(t.id_expert) ? t.id_expert : null })) })
        } catch (error) { return echec(res, error, "L'annuaire ne peut pas être chargé.") }
    },

    /* ------------------------------ Compte ------------------------------ */

    /** Champ `media` (photo ou vidéo) et, pour une vidéo, `apercu` (image extraite par le navigateur). */
    analyser: async (req: Request, res: Response) => {
        const compte = moi(req)
        const media = (req as any).files?.media, apercu = (req as any).files?.apercu
        let garde = false, videoGardee = false, image: string | null = null
        try {
            if (!(await iaDisponible())) return Responder(res, HttpStatusCode.NotAcceptable, FERME)
            if (!compte) return Responder(res, HttpStatusCode.Unauthorized, 'Connectez-vous pour lancer une analyse.')
            if (!media || Array.isArray(media)) return Responder(res, HttpStatusCode.NotAcceptable, 'Choisissez une photo ou une vidéo.')
            if (enCours.has(compte)) return Responder(res, HttpStatusCode.Conflict, 'Une analyse est déjà en cours. Attendez son résultat.')
            if (enCours.size >= MAX_SIMULTANEES) return Responder(res, HttpStatusCode.TooManyRequests, "Beaucoup d'analyses sont en cours. Réessayez dans une minute.")
            enCours.add(compte); garde = true

            const L = limitesIA()
            // Une analyse échouée ne compte pas pour la personne, mais compte dans le plafond général (elle a pu être facturée).
            const [miennes, toutes] = await Promise.all([
                DiagnosticsIA.count({ where: { id_user: compte, statut: { [Op.ne]: 'echoue' }, createdAt: depuisHier() } as any }),
                DiagnosticsIA.count({ where: { createdAt: depuisHier() } as any }),
            ])
            if (miennes >= L.analyses_compte) return Responder(res, HttpStatusCode.TooManyRequests, `Vous avez utilisé vos ${L.analyses_compte} analyses des dernières 24 heures. Réessayez plus tard.`)
            if (toutes >= L.analyses_total) return Responder(res, HttpStatusCode.TooManyRequests, "HewAgri AI a atteint son nombre d'analyses pour aujourd'hui. Réessayez plus tard.")

            const debut = Buffer.alloc(16)
            const f = await fs.promises.open(media.tempFilePath, 'r')
            try { await f.read(debut, 0, 16, 0) } finally { await f.close() }
            const mime = typeVideo(debut)
            const reduire = (source: string) => sharp(source).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer()
            let photo: Buffer | null = null
            if (mime) {
                if (apercu && !Array.isArray(apercu)) photo = await reduire(apercu.tempFilePath).catch(() => null)
            } else {
                if (media.size > MAX_PHOTO) return Responder(res, HttpStatusCode.PayloadTooLarge, 'Cette photo est trop lourde (12 Mo au plus).')
                photo = await reduire(media.tempFilePath).catch(() => null)
                if (!photo) return Responder(res, HttpStatusCode.NotAcceptable, "Ce fichier n'est pas lisible. Choisissez une photo JPG, PNG ou WebP, ou une vidéo MP4, MOV ou WebM.")
            }
            if (photo) {
                const nom = generateFilename({ prefix: 'ia', tempname: 'photo.jpg' })
                await fs.promises.writeFile(path.join(DOSSIER_IMAGES, nom), photo)
                image = `__assets/as_assets/${nom}`
            }
            const demande = normaliserDemande(req.body)
            const d = (await DiagnosticsIA.create({ id_user: compte, media: mime ? 'video' : 'photo', image, ...demande, statut: 'en_cours' })).toJSON() as any
            garde = false; videoGardee = Boolean(mime); image = null
            conclureAnalyse(d.id, compte, { photo: mime ? undefined : photo!, video: mime ? { chemin: media.tempFilePath, mime } : undefined, domaine: demande.domaine, espece: demande.espece_indiquee, notes: demande.notes })
            return Responder(res, HttpStatusCode.Created, diagnosticVue(d))
        } catch (error) {
            supprimerImage(image)
            return echec(res, error, "L'analyse n'a pas pu être lancée. Réessayez.")
        } finally {
            if (garde) enCours.delete(compte)
            if (videoGardee) { if (apercu?.tempFilePath) fs.unlink(apercu.tempFilePath, () => { }) } else oublierTemporaires(req)
        }
    },

    mesAnalyses: async (req: Request, res: Response) => {
        try {
            const rows = await DiagnosticsIA.findAll({ where: { id_user: moi(req), masque: false }, attributes: { exclude: ['rapport'] }, order: [['id', 'DESC']], limit: 60, raw: true })
            return Responder(res, HttpStatusCode.Ok, { rows: rows.map((d) => diagnosticVue(d)) })
        } catch (error) { return echec(res, error, 'Vos analyses ne peuvent pas être chargées.') }
    },

    monAnalyse: async (req: Request, res: Response) => {
        try {
            const d = await monDiagnostic(req)
            if (!d) return Responder(res, HttpStatusCode.NotFound, 'Analyse introuvable.')
            const questions = await QuestionsIA.findAll({ where: { id_diagnostic: (d.toJSON() as any).id, reponse: { [Op.ne]: null } } as any, attributes: ['id', 'question', 'reponse'], order: [['id', 'ASC']], raw: true })
            return Responder(res, HttpStatusCode.Ok, { ...diagnosticVue(d.toJSON(), true), questions })
        } catch (error) { return echec(res, error, "Cette analyse ne peut pas être chargée.") }
    },

    /** Retire une analyse : la photo, le rapport et les échanges sont effacés ; seule la ligne de comptage reste. */
    supprimerAnalyse: async (req: Request, res: Response) => {
        try {
            const d = await monDiagnostic(req)
            if (!d) return Responder(res, HttpStatusCode.NotFound, 'Analyse introuvable.')
            const { id, image, statut, createdAt } = d.toJSON() as any
            if (statutDiagnostic({ statut, createdAt }) === 'en_cours') return Responder(res, HttpStatusCode.Conflict, "Attendez la fin de l'analyse.")
            await QuestionsIA.update({ question: '', reponse: null }, { where: { id_diagnostic: id } })
            await d.update({ masque: true, image: null, rapport: null, notes: null })
            supprimerImage(image)
            return Responder(res, HttpStatusCode.Ok, 'Analyse supprimée.')
        } catch (error) { return echec(res, error, "L'analyse n'a pas pu être supprimée.") }
    },

    /** Le rapport est relu en base : la page n'envoie que la question. */
    questionner: async (req: Request, res: Response) => {
        const compte = moi(req), question = String(req.body?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 600)
        try {
            if (!(await iaDisponible())) return Responder(res, HttpStatusCode.NotAcceptable, FERME)
            if (question.length < 2) return Responder(res, HttpStatusCode.NotAcceptable, 'Écrivez votre question.')
            const d = (await monDiagnostic(req))?.toJSON() as any
            if (!d || d.statut !== 'termine') return Responder(res, HttpStatusCode.NotFound, 'Analyse introuvable.')
            const L = limitesIA()
            const [ici, miennes, toutes] = await Promise.all([
                QuestionsIA.count({ where: { id_diagnostic: d.id } }), QuestionsIA.count({ where: { id_user: compte, createdAt: depuisHier() } as any }), QuestionsIA.count({ where: { createdAt: depuisHier() } as any }),
            ])
            if (ici >= MAX_QUESTIONS_PAR_DIAGNOSTIC) return Responder(res, HttpStatusCode.TooManyRequests, 'Cette analyse a atteint son nombre de questions. Lancez une nouvelle analyse.')
            if (miennes >= L.questions_compte || toutes >= L.questions_total) return Responder(res, HttpStatusCode.TooManyRequests, 'Le nombre de questions des dernières 24 heures est atteint. Réessayez plus tard.')
            const q = await QuestionsIA.create({ id_diagnostic: d.id, id_user: compte, question })
            const [{ experts, traitements }, historique] = await Promise.all([
                validees(), QuestionsIA.findAll({ where: { id_diagnostic: d.id, reponse: { [Op.ne]: null } } as any, order: [['id', 'ASC']], raw: true }),
            ])
            const r = await repondreQuestion(texteQuestion({ rapport: lireObjetJSON(d.rapport), catalogue: catalogueUtile(traitements, d.categorie).slice(0, 30), experts: experts.slice(0, 40), historique: historique as any[], question }))
            await q.update({ reponse: r.texte, jetons_entree: r.entree, jetons_sortie: r.sortie })
            return Responder(res, HttpStatusCode.Created, { id: (q.toJSON() as any).id, question, reponse: r.texte })
        } catch (error) {
            if (error instanceof ErreurIA) return Responder(res, HttpStatusCode.FailedDependency, error.message)
            return echec(res, error, "La réponse n'a pas pu être obtenue. Réessayez.")
        }
    },

    mesFiches: async (req: Request, res: Response) => {
        try {
            const [experts, traitements] = await Promise.all([ExpertsIA, TraitementsIA].map((m) => m.findAll({ where: { propose_par: moi(req) }, order: [['id', 'DESC']], raw: true })))
            return Responder(res, HttpStatusCode.Ok, { experts: (experts as any[]).map((x) => ({ ...expertVue(x), ...suivi(x) })), traitements: (traitements as any[]).map((x) => ({ ...traitementVue(x), ...suivi(x) })) })
        } catch (error) { return echec(res, error, 'Vos fiches ne peuvent pas être chargées.') }
    },

    /** Proposition ou modification par un compte : la fiche (re)passe toujours par la validation. */
    proposerFiche: async (req: Request, res: Response) => {
        const G = GENRES[req.params.genre], compte = moi(req), id = entier(req.params.id)
        if (!G || !compte) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
        try {
            const { erreur, champs } = G.normaliser(req.body)
            if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
            if (!(await pointDeVenteValide(champs!.id_expert ?? null, compte))) return Responder(res, HttpStatusCode.NotAcceptable, 'Point de vente introuvable.')
            const suite = { ...champs, statut: 'en_attente', motif_rejet: null, propose_par: compte }
            if (!id) {
                if ((await G.modele.count({ where: { propose_par: compte } })) >= 50) return Responder(res, HttpStatusCode.TooManyRequests, 'Vous avez atteint le nombre de fiches autorisé.')
                const x = await G.modele.create(suite)
                return Responder(res, HttpStatusCode.Created, { ...G.vue(x.toJSON()), ...suivi(x.toJSON()) })
            }
            const x = await G.modele.findOne({ where: { id, propose_par: compte } })
            if (!x) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
            await x.update(suite)
            return Responder(res, HttpStatusCode.Ok, { ...G.vue(x.toJSON()), ...suivi(x.toJSON()) })
        } catch (error) { return echec(res, error, "La fiche n'a pas pu être enregistrée.") }
    },

    /* -------------------------- Administration -------------------------- */

    adminFiches: async (_req: Request, res: Response) => {
        try {
            const [experts, traitements] = await Promise.all([ExpertsIA, TraitementsIA].map((m) => m.findAll({ order: [['id', 'DESC']], raw: true })))
            return Responder(res, HttpStatusCode.Ok, { experts: (experts as any[]).map((x) => ({ ...expertVue(x), ...suivi(x), propose: Boolean(x.propose_par) })), traitements: (traitements as any[]).map((x) => ({ ...traitementVue(x), ...suivi(x), propose: Boolean(x.propose_par) })) })
        } catch (error) { return echec(res, error, 'Les fiches ne peuvent pas être chargées.') }
    },

    /** Une fiche créée par l'administration est validée d'office ; une modification garde le statut et l'auteur. */
    adminEnregistrer: async (req: Request, res: Response) => {
        const G = GENRES[req.params.genre], id = entier(req.params.id)
        if (!G) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
        try {
            const { erreur, champs } = G.normaliser(req.body)
            if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
            if (!(await pointDeVenteValide(champs!.id_expert ?? null, null))) return Responder(res, HttpStatusCode.NotAcceptable, 'Point de vente introuvable.')
            if (!id) return Responder(res, HttpStatusCode.Created, G.vue((await G.modele.create({ ...champs, statut: 'validee', traite_par: moi(req) })).toJSON()))
            const x = await G.modele.findOne({ where: { id } })
            if (!x) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
            await x.update(champs)
            return Responder(res, HttpStatusCode.Ok, G.vue(x.toJSON()))
        } catch (error) { return echec(res, error, "La fiche n'a pas pu être enregistrée.") }
    },

    adminModerer: async (req: Request, res: Response) => {
        const G = GENRES[req.params.genre], valider = req.body?.valider === true, motif = String(req.body?.motif ?? '').trim().slice(0, 500)
        if (!G) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
        if (!valider && motif.length < 3) return Responder(res, HttpStatusCode.NotAcceptable, 'Indiquez le motif.')
        try {
            const x = await G.modele.findOne({ where: { id: entier(req.params.id) } })
            if (!x) return Responder(res, HttpStatusCode.NotFound, 'Fiche introuvable.')
            await x.update({ statut: valider ? 'validee' : 'rejetee', motif_rejet: valider ? null : motif, traite_par: moi(req) })
            return Responder(res, HttpStatusCode.Ok, valider ? 'Fiche validée : elle est visible sur le site.' : 'Fiche retirée du site.')
        } catch (error) { return echec(res, error, "L'action n'a pas abouti.") }
    },

    /** Utilisation sur 30 jours, sans nom ni photo : les analyses restent privées. */
    adminSuivi: async (_req: Request, res: Response) => {
        try {
            const mois = { createdAt: { [Op.gte]: new Date(Date.now() - 30 * 24 * 3600 * 1000) } } as any
            const [parStatut, maladies, jour, questions, jetons, recentes] = await Promise.all([
                DiagnosticsIA.count({ where: mois, group: ['statut'] } as any) as any,
                DiagnosticsIA.findAll({ where: { ...mois, statut: 'termine', etat: { [Op.ne]: 'sain' }, categorie: { [Op.ne]: 'inconnu' } }, attributes: ['categorie', 'diagnostic', [fn('COUNT', col('id')), 'nombre']], group: ['categorie', 'diagnostic'], order: [[fn('COUNT', col('id')), 'DESC']], limit: 10, raw: true } as any),
                DiagnosticsIA.count({ where: { createdAt: depuisHier() } as any }), QuestionsIA.count({ where: mois }),
                Promise.all([DiagnosticsIA, QuestionsIA].map((m) => m.findOne({ where: mois, attributes: [[fn('SUM', col('jetons_entree')), 'entree'], [fn('SUM', col('jetons_sortie')), 'sortie']], raw: true } as any))),
                DiagnosticsIA.findAll({ attributes: ['id', 'media', 'categorie', 'diagnostic', 'etat', 'urgence', 'statut', 'erreur', 'duree_ms', 'createdAt'], order: [['id', 'DESC']], limit: 50, raw: true }),
            ])
            const N = Object.fromEntries((parStatut as any[]).map((x) => [x.statut, Number(x.count)]))
            const somme = (cle: string) => (jetons as any[]).reduce((s, x) => s + (Number(x?.[cle]) || 0), 0)
            return Responder(res, HttpStatusCode.Ok, {
                disponible: await iaDisponible(), modele: modeleIA(), limites: limitesIA(), termines: N.termine || 0, echoues: N.echoue || 0, aujourdhui: jour, questions,
                jetons_entree: somme('entree'), jetons_sortie: somme('sortie'), maladies: (maladies as any[]).map((m) => ({ ...m, nombre: Number(m.nombre) })),
                recentes: (recentes as any[]).map((d) => ({ ...d, statut: statutDiagnostic(d) })), duree_max_ms: DUREE_MAX_ANALYSE_MS,
            })
        } catch (error) { return echec(res, error, "Le suivi ne peut pas être chargé.") }
    },

    /* Clé Gemini : super-administration. Elle s'écrit et se remplace, elle ne se relit jamais. */

    adminCle: async (_req: Request, res: Response) => {
        try { return Responder(res, HttpStatusCode.Ok, await etatCle()) } catch (error) { return echec(res, error, 'Le réglage ne peut pas être chargé.') }
    },

    adminEnregistrerCle: async (req: Request, res: Response) => {
        try {
            await enregistrerCle(String(req.body?.cle_api ?? '').trim(), moi(req))
            return Responder(res, HttpStatusCode.Ok, await etatCle())
        } catch (error) {
            if (error instanceof ErreurIA) return Responder(res, HttpStatusCode.NotAcceptable, error.message)
            return echec(res, error, "La clé n'a pas pu être enregistrée.")
        }
    },

    adminRetirerCle: async (req: Request, res: Response) => {
        try { await retirerCle(moi(req)); return Responder(res, HttpStatusCode.Ok, await etatCle()) } catch (error) { return echec(res, error, "La clé n'a pas pu être retirée.") }
    },
}
