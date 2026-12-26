/**
 * Prévisions de MET Norway (api.met.no, licence CC BY 4.0, sans clé), lues par le
 * serveur uniquement. Conditions du service : s'identifier, 4 décimales au plus,
 * respecter « Expires », et 3 heures entre deux demandes identiques hors d'Europe.
 */
import axios from 'axios'
import { log } from 'console'
import { lireSerie, Pas } from '../__helpers/helper.meteo'

/** Client séparé : services.payements.ts pose sur l'axios commun un intercepteur qui change les refus en réponses normales. */
const client = axios.create()
const URL_METEO = () => process.env.METEO_API_URL || 'https://api.met.no/weatherapi/locationforecast/2.0/complete'
const IDENTITE = () => process.env.METEO_USER_AGENT || 'HewAgri/1.0 https://kivugreen.cd'
const FRAICHEUR = 3 * 3600 * 1000, SECOURS = 24 * 3600 * 1000, MAX_LIEUX = 500, MAX_ENSEMBLE = 6

export class ErreurMeteo extends Error { }
export interface Prevision { serie: Pas[], altitude: number | null, publiee_le: string | null, lue_le: number }
interface Entree extends Prevision { expire: number, modifiee: string | null }
/** Pour l'administration : dernière lecture réussie et dernier échec depuis le démarrage du serveur. */
const sante: { derniere_lecture: number | null, dernier_echec: number | null, motif: string | null } = { derniere_lecture: null, dernier_echec: null, motif: null }
export const santeMeteo = () => ({ ...sante, lieux_en_memoire: cache.size })
const cache = new Map<string, Entree>(), enCours = new Map<string, Promise<Prevision>>()

async function lire(cle: string, lat: number, lon: number): Promise<Prevision> {
    const ancienne = cache.get(cle), maintenant = Date.now()
    try {
        const r = await client.get(URL_METEO(), {
            params: { lat, lon }, timeout: 12000, maxContentLength: 3 * 1024 * 1024, validateStatus: (s) => s === 200 || s === 203 || (s === 304 && Boolean(ancienne)),
            headers: { 'User-Agent': IDENTITE(), ...(ancienne?.modifiee ? { 'If-Modified-Since': ancienne.modifiee } : {}) },
        })
        const expire = Math.max(Date.parse(String(r.headers.expires)) || 0, maintenant + FRAICHEUR)
        const serie = r.status === 304 ? ancienne!.serie : lireSerie(r.data)
        if (serie.length < 24) throw new Error('prévision incomplète')
        const altitude = r.status === 304 ? ancienne!.altitude : r.data?.geometry?.coordinates?.[2]
        const e: Entree = {
            serie, altitude: Number.isFinite(altitude) ? altitude : null, publiee_le: r.status === 304 ? ancienne!.publiee_le : r.data?.properties?.meta?.updated_at || null, lue_le: maintenant, expire,
            modifiee: String(r.headers['last-modified'] || '') || ancienne?.modifiee || null,
        }
        cache.delete(cle); cache.set(cle, e)
        sante.derniere_lecture = maintenant
        while (cache.size > MAX_LIEUX) cache.delete(cache.keys().next().value as string)
        return e
    } catch (e: any) {
        log('Météo : prévision non reçue', e?.response?.status || e?.code || e?.message)
        sante.dernier_echec = maintenant; sante.motif = String(e?.response?.status || e?.code || e?.message).slice(0, 80)
        if (ancienne && maintenant - ancienne.lue_le < SECOURS) { ancienne.expire = maintenant + 5 * 60 * 1000; return ancienne }
        throw new ErreurMeteo('Les prévisions ne sont pas disponibles pour le moment. Réessayez dans quelques minutes.')
    }
}

/**
 * Arrondi à 0,01 degré (environ 1 km) : les voisins partagent la même lecture et
 * la position exacte d'une parcelle ne quitte jamais le serveur.
 */
export async function previsionDe(lat: number, lon: number): Promise<Prevision> {
    const a = Math.round(lat * 100) / 100 + 0, o = Math.round(lon * 100) / 100 + 0, cle = `${a},${o}`
    const e = cache.get(cle)
    if (e && e.expire > Date.now()) return e
    const deja = enCours.get(cle)
    if (deja) return deja
    if (enCours.size >= MAX_ENSEMBLE) {
        if (e && Date.now() - e.lue_le < SECOURS) return e
        throw new ErreurMeteo('Beaucoup de demandes en ce moment. Réessayez dans quelques secondes.')
    }
    const p = lire(cle, a, o).finally(() => enCours.delete(cle))
    enCours.set(cle, p)
    return p
}
export const viderCacheMeteo = () => cache.clear()
