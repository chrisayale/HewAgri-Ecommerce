/**
 * Appel du modèle Gemini pour HewAgri AI, depuis le serveur uniquement.
 * Clé : GEMINI_API_KEY (fichier .env du serveur, jamais dans le code ni dans
 * les journaux). Modèle : GEMINI_MODEL, par défaut celui de HewAgri-Detect-main.
 */
import axios from 'axios'
import fs from 'fs'
import { log } from 'console'
import { CONSIGNE_DIAGNOSTIC, CONSIGNE_QUESTION, SCHEMA_RAPPORT, normaliserRapport, normaliserReponse, Rapport } from '../__helpers/helper.hewagriai'

const MODELE_DEFAUT = 'gemini-4-hydrogen'
export const modeleIA = () => process.env.GEMINI_MODEL || MODELE_DEFAUT
export const iaDisponible = () => Boolean(process.env.GEMINI_API_KEY)
/** Client séparé : services.payements.ts pose sur l'axios commun un intercepteur qui change les refus (4xx, 5xx) en réponses normales. */
const client = axios.create()
const API = () => process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta'
const entete = () => ({ 'x-goog-api-key': process.env.GEMINI_API_KEY || '' })
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/** Message affichable à l'utilisateur ; le détail technique reste dans les journaux. */
export class ErreurIA extends Error { }
const INDISPONIBLE = "Le service d'analyse est momentanément indisponible. Réessayez dans quelques minutes."

export interface ReponseIA { texte: string, entree: number, sortie: number, modele: string }

async function generer({ parts, consigne, schema, reflexion, maxJetons, delai }: { parts: any[], consigne: string, schema?: any, reflexion: 'LOW' | 'MEDIUM', maxJetons: number, delai: number }): Promise<ReponseIA> {
    const modele = modeleIA(), debut = Date.now()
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

export async function repondreQuestion(texte: string): Promise<ReponseIA> {
    const r = await generer({ parts: [{ text: texte }], consigne: CONSIGNE_QUESTION, reflexion: 'LOW', maxJetons: 8192, delai: 50000 })
    return { ...r, texte: normaliserReponse(r.texte) }
}
