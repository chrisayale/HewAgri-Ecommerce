/**
 * Voix du vocal météo : Piper (libre, hors ligne) puis ffmpeg, installés à côté de l'API.
 * Voix fr_FR-siwis-medium : corpus SIWIS, université d'Édimbourg, CC BY 4.0.
 * Sans ces outils, l'assistant répond comme avant, sans vocal.
 */
import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { access, mkdtemp, readFile, rm, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { log } from 'console'

const DOSSIER = process.env.VOIX_DOSSIER || '/var/www/kivugreen/voix'
const OUTILS = { piper: process.env.VOIX_PIPER || join(DOSSIER, 'env/bin/piper'), ffmpeg: process.env.VOIX_FFMPEG || join(DOSSIER, 'ffmpeg'), modele: process.env.VOIX_MODELE || join(DOSSIER, 'fr_FR-siwis-medium.onnx') }
const DUREE_MAX_MS = 60000, MEMOIRE_MS = 2 * 3600 * 1000, MAX_VOCAUX = 60, EN_MEME_TEMPS = 2, MAX_ATTENTE = 8

/** `onde` : 64 hauteurs de 0 à 100, dessinées par WhatsApp. */
export interface Vocal { audio: string, secondes: number, onde: string }

let presence: { la: boolean, lu: number } | null = null
export async function voixDisponible(): Promise<boolean> {
    if (!presence || Date.now() - presence.lu > 60000) presence = { la: await Promise.all(Object.values(OUTILS).map((f) => access(f))).then(() => true, () => false), lu: Date.now() }
    return presence.la
}

function lancer(programme: string, args: string[], entree?: string): Promise<void> {
    return new Promise((ok, non) => {
        const p = spawn(programme, args, { stdio: ['pipe', 'ignore', 'pipe'], timeout: DUREE_MAX_MS, killSignal: 'SIGKILL', windowsHide: true })
        let erreur = ''
        p.stderr.on('data', (d) => { erreur = (erreur + d).slice(-300) })
        p.on('error', non)
        p.on('close', (code) => (code === 0 ? ok() : non(new Error(`voix : arrêt ${code} ${erreur}`))))
        p.stdin.on('error', () => { })
        p.stdin.end(entree || '')
    })
}
/** Durée et dessin du son, lus dans le WAV (16 bits, une voie). */
export function lireWav(b: Buffer): { secondes: number, onde: number[] } {
    const i = b.indexOf('data', 12, 'latin1') + 8, frequence = b.readUInt32LE(24), n = Math.floor((b.length - i) / 2), pas = Math.max(1, Math.floor(n / 64))
    const forces = Array.from({ length: 64 }, (_, k) => { let s = 0, c = 0; for (let j = k * pas; j < Math.min(n, (k + 1) * pas); j += 8) { s += Math.abs(b.readInt16LE(i + j * 2)); c++ } return c ? s / c : 0 })
    const max = Math.max(...forces, 1)
    return { secondes: Math.max(1, Math.round(n / frequence)), onde: forces.map((f) => Math.round((f / max) * 100)) }
}
async function fabriquer(texte: string): Promise<Vocal> {
    const d = await mkdtemp(join(tmpdir(), 'voix-')), wav = join(d, 'a.wav'), ogg = join(d, 'a.ogg')
    try {
        await lancer(OUTILS.piper, ['-m', OUTILS.modele, '--length-scale', '1.1', '--sentence-silence', '0.4', '-f', wav], texte)
        await lancer(OUTILS.ffmpeg, ['-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '24k', '-application', 'voip', ogg])
        if ((await stat(ogg)).size < 1000) throw new Error('voix : fichier vide')
        const { secondes, onde } = lireWav(await readFile(wav))
        return { audio: (await readFile(ogg)).toString('base64'), secondes, onde: Buffer.from(onde).toString('base64') }
    } finally { await rm(d, { recursive: true, force: true }).catch(() => { }) }
}

const vocaux = new Map<string, { quand: number, vocal: Promise<Vocal | null> }>()
let actifs = 0
const file: (() => void)[] = []
async function aSonTour(texte: string): Promise<Vocal | null> {
    if (actifs >= EN_MEME_TEMPS) await new Promise<void>((ok) => file.push(ok)); else actifs++
    try { return await fabriquer(texte) } catch (e: any) { log('Vocal météo :', e?.message); return null } finally { const suivant = file.shift(); if (suivant) suivant(); else actifs-- }
}
/** Commence le vocal et rend son jeton, sans attendre ; null si la voix manque ou si trop de vocaux attendent. */
export async function preparerVocal(texte: string): Promise<string | null> {
    if (!(await voixDisponible())) return null
    const jeton = createHash('sha256').update(texte).digest('hex'), t = Date.now()
    vocaux.forEach((v, k) => { if (t - v.quand > MEMOIRE_MS) vocaux.delete(k) })
    if (vocaux.has(jeton)) return jeton
    if (file.length >= MAX_ATTENTE) return null
    if (vocaux.size >= MAX_VOCAUX) vocaux.delete(vocaux.keys().next().value as string)
    const vocal = aSonTour(texte)
    vocaux.set(jeton, { quand: t, vocal })
    vocal.then((v) => { if (!v) vocaux.delete(jeton) })
    return jeton
}
export const vocalDe = async (jeton: string): Promise<Vocal | null> => (await vocaux.get(jeton)?.vocal) || null
