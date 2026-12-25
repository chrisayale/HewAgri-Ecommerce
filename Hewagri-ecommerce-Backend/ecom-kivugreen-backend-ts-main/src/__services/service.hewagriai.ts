/**
 * Appel du modèle Gemini pour HewAgri AI, depuis le serveur uniquement.
 * Clé : saisie dans l'administration (chiffrée en base) ou, à défaut,
 * GEMINI_API_KEY du .env. Jamais dans le code, les journaux ni une réponse. Modèle : GEMINI_MODEL, par défaut celui de HewAgri-Detect-main.
 */
import axios from 'axios'
import fs from 'fs'
import { log } from 'console'
import { chiffrer, dechiffrer } from '../__helpers/helper.chiffrement'
import { ReglagesIA } from '../__models/model.hewagriai'
import { CONSIGNE_DIAGNOSTIC, CONSIGNE_QUESTION, SCHEMA_RAPPORT, normaliserRapport, normaliserReponse, Rapport } from '../__helpers/helper.hewagriai'

const MODELE_DEFAUT = 'gemini-4-hydrogen'
export const modeleIA = () => process.env.GEMINI_MODEL || MODELE_DEFAUT
/** Client séparé : services.payements.ts pose sur l'axios commun un intercepteur qui change les refus (4xx, 5xx) en réponses normales. */
const client = axios.create()
const API = () => process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta'
let cle = '', lueLe = 0
const entete = () => ({ 'x-goog-api-key': cle })

/** Relit la clé, au plus toutes les 30 secondes. À appeler avant tout appel au modèle. */
export async function iaDisponible(): Promise<boolean> {
    if (!lueLe || Date.now() - lueLe > 30000) {
        let enBase: string | null = null
        try { enBase = dechiffrer(((await ReglagesIA.findOne({ where: { id: 1 }, raw: true })) as any)?.cle_chiffree) } catch (e: any) { log('HewAgri AI : réglages illisibles', e?.message) }
        cle = enBase || process.env.GEMINI_API_KEY || ''
        lueLe = Date.now()
    }
    return Boolean(cle)
}

/** Ce que l'administration peut voir : jamais la clé, seulement ses 4 derniers caractères. */
export async function etatCle() {
    const r = (await ReglagesIA.findOne({ where: { id: 1 }, raw: true })) as any
    const lisible = Boolean(dechiffrer(r?.cle_chiffree))
    return {
        source: lisible ? 'administration' : process.env.GEMINI_API_KEY ? 'serveur' : null, fin: lisible ? r.cle_fin : null,
        illisible: Boolean(r?.cle_chiffree) && !lisible, modifiee_le: lisible ? r.updatedAt : null,
    }
}

/** Vérifie la clé auprès de Google (lecture du modèle, gratuite) avant de l'enregistrer. */
export async function enregistrerCle(valeur: string, compte: number) {
    if (!/^[\w.-]{20,300}$/.test(valeur)) throw new ErreurIA("Cette clé n'est pas valide. Copiez-la en entier depuis Google AI Studio.")
    try {
        await client.get(`${API()}/models/${modeleIA()}`, { headers: { 'x-goog-api-key': valeur }, timeout: 15000 })
    } catch (e: any) {
        const code = e?.response?.status
        log('HewAgri AI : vérification de la clé refusée', code || e?.code || 'erreur')
        if ([400, 401, 403].includes(code)) throw new ErreurIA("Google refuse cette clé. Vérifiez-la dans Google AI Studio, ainsi que ses restrictions.")
        if (code === 404) throw new ErreurIA(`Cette clé ne donne pas accès au modèle ${modeleIA()}.`)
        throw new ErreurIA("Google n'a pas répondu : la clé n'a pas été enregistrée. Réessayez dans un instant.")
    }
    await ReglagesIA.upsert({ id: 1, cle_chiffree: chiffrer(valeur), cle_fin: valeur.slice(-4), modifie_par: compte })
    lueLe = 0
}

export async function retirerCle(compte: number) {
    await ReglagesIA.update({ cle_chiffree: null, cle_fin: null, modifie_par: compte }, { where: { id: 1 } })
    lueLe = 0
}
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/** Message affichable à l'utilisateur ; le détail technique reste dans les journaux. */
export class ErreurIA extends Error { }
const INDISPONIBLE = "Le service d'analyse est momentanément indisponible. Réessayez dans quelques minutes."

export interface ReponseIA { texte: string, entree: number, sortie: number, modele: string }

async function generer({ parts, consigne, schema, reflexion, maxJetons, delai }: { parts: any[], consigne: string, schema?: any, reflexion: 'LOW' | 'MEDIUM', maxJetons: number, delai: number }): Promise<ReponseIA> {
    const modele = modeleIA(), debut = Date.now()
    if (!(await iaDisponible())) throw new ErreurIA(INDISPONIBLE)
    for (let essai = 1; ; essai++) {
        try {
            const { data } = await client.post(`${API()}/models/${modele}:generateContent`, {
                systemInstruction: { parts: [{ text: consigne }] },
                contents: [{ role: 'user', parts }],
                generationConfig: { maxOutputTokens: maxJetons, thinkingConfig: { thinkingLevel: reflexion }, ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}) },
            }, { headers: entete(), timeout: delai, maxBodyLength: Infinity, maxContentLength: 20 * 1024 * 1024 })
            const c = data?.candidates?.[0]
            const texte = (c?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('').trim()
            if (!texte || (c.finishReason && c.finishReason !== 'STOP')) {
                log('HewAgri AI : réponse inutilisable', data?.promptFeedback?.blockReason || c?.finishReason || 'vide')
                throw new ErreurIA("L'analyse n'a pas donné de résultat. Essayez avec une autre photo, plus nette et plus proche.")
            }
            const u = data.usageMetadata || {}
            return { texte, entree: Number(u.promptTokenCount) || 0, sortie: (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0), modele }
        } catch (e: any) {
            if (e instanceof ErreurIA) throw e
            const code = e?.response?.status
            // Jamais l'erreur axios entière : elle contient la clé et la photo.
            log('HewAgri AI : appel refusé', code || e?.code || 'erreur', String(e?.response?.data?.error?.status || ''), `essai ${essai}`)
            if ([500, 502, 503].includes(code) && essai < 3 && Date.now() - debut < 45000) { await attendre(1500 * essai); continue }
            if (code === 429) throw new ErreurIA("Trop d'analyses en ce moment. Réessayez dans quelques minutes.")
            if (code === 400 || code === 413) throw new ErreurIA("Ce fichier n'a pas pu être analysé. Essayez avec une photo, ou une vidéo plus courte.")
            throw new ErreurIA(INDISPONIBLE)
        }
    }
}

/**
 * Dépose une vidéo chez Gemini depuis le disque, sans la charger en mémoire (le
 * serveur redémarre au-delà de 500 Mo), puis attend qu'elle soit prête.
 */
async function deposerVideo(chemin: string, mime: string): Promise<{ nom: string, uri: string }> {
    const taille = (await fs.promises.stat(chemin)).size
    let nom = ''
    try {
        const debut = await client.post(API().replace(/\/v1beta$/, '/upload/v1beta/files'), { file: { display_name: 'hewagri-ai' } }, {
            headers: { ...entete(), 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(taille), 'X-Goog-Upload-Header-Content-Type': mime }, timeout: 20000,
        })
        const { data } = await client.post(String(debut.headers['x-goog-upload-url']), fs.createReadStream(chemin), {
            headers: { 'Content-Length': String(taille), 'Content-Type': mime, 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, timeout: 90000, maxBodyLength: Infinity, maxRedirects: 0,
        })
        let f = data.file
        nom = f.name
        for (let i = 0; f.state === 'PROCESSING' && i < 30; i++) { await attendre(2000); f = (await client.get(`${API()}/${nom}`, { headers: entete(), timeout: 10000 })).data }
        if (f.state && f.state !== 'ACTIVE') throw new ErreurIA("Cette vidéo n'a pas pu être lue. Essayez une vidéo plus courte ou une photo.")
        return { nom, uri: f.uri }
    } catch (e: any) {
        if (nom) oublierVideo(nom)
        if (e instanceof ErreurIA) throw e
        log('HewAgri AI : dépôt de la vidéo refusé', e?.response?.status || e?.code || 'erreur')
        throw new ErreurIA(INDISPONIBLE)
    }
}
/** Sans effet si elle échoue : Gemini efface les fichiers au bout de 48 h. */
const oublierVideo = (nom: string) => { client.delete(`${API()}/${nom}`, { headers: entete(), timeout: 10000 }).catch(() => { }) }

/** `photo` : image réduite en mémoire ; `video` : fichier temporaire sur le disque. */
export async function analyserMedia({ photo, video, texte, catalogue }: { photo?: Buffer, video?: { chemin: string, mime: string }, texte: string, catalogue: any[] }): Promise<{ rapport: Rapport, usage: ReponseIA }> {
    const depot = video ? await deposerVideo(video.chemin, video.mime) : null
    try {
        const media = depot ? { fileData: { mimeType: video!.mime, fileUri: depot.uri } } : { inlineData: { mimeType: 'image/jpeg', data: photo!.toString('base64') } }
        const usage = await generer({ parts: [media, { text: texte }], consigne: CONSIGNE_DIAGNOSTIC, schema: SCHEMA_RAPPORT, reflexion: 'MEDIUM', maxJetons: 32768, delai: 120000 })
        let brut: any = null
        try { brut = JSON.parse(usage.texte) } catch { log('HewAgri AI : JSON illisible') }
        const rapport = normaliserRapport(brut, catalogue, Boolean(video))
        if (!rapport) throw new ErreurIA("L'analyse n'a pas donné de résultat lisible. Réessayez.")
        return { rapport, usage }
    } finally { if (depot) oublierVideo(depot.nom) }
}

/** Question libre posée à l'assistant WhatsApp (helper.assistant.ts). */
export const repondreAssistant = (consigne: string, texte: string) => generer({ parts: [{ text: texte }], consigne, reflexion: 'LOW', maxJetons: 4096, delai: 40000 })

export async function repondreQuestion(texte: string): Promise<ReponseIA> {
    const r = await generer({ parts: [{ text: texte }], consigne: CONSIGNE_QUESTION, reflexion: 'LOW', maxJetons: 8192, delai: 50000 })
    return { ...r, texte: normaliserReponse(r.texte) }
}
