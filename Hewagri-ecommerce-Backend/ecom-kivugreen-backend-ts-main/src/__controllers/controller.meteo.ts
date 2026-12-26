/**
 * Espace météo agricole de la boutique (/meteo).
 *  - visiteurs : recherche d'un lieu, prévisions et conseils ;
 *  - compte connecté : ses propres parcelles.
 *  - assistant WhatsApp : rechercherLieux, lieuParId et bulletinDe (service.assistant.ts).
 * Règles : helper.meteo.ts ; prévisions : service.meteo.ts.
 */
import { Request, Response } from 'express'
import { literal, Op } from 'sequelize'
import { log } from 'console'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { alertesDe, chercherVilles, cleLieu, cleSon, conseilsDe, debutDe, decalageDe, enRDC, heuresDe, joursDe, LIBELLE_CIEL, variantesDe, villeDe } from '../__helpers/helper.meteo'
import { ErreurMeteo, previsionDe } from '../__services/service.meteo'
import { Chefferies } from '../__models/model.chefferies'
import { Groupements } from '../__models/model.groupements'
import { Parcelles } from '../__models/model.parcelles'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { Villages } from '../__models/model.villages'

const moi = (req: Request) => Number((req as any).currentuser?.__id) || 0
const echec = (res: Response, error: any, message: string) => { log(error?.message || error); return Responder(res, HttpStatusCode.InternalServerError, message) }

export interface Lieu { id: string, nom: string, detail: string, province: string | null, lat: number, lon: number }

/** Provinces et territoires : 300 lignes qui ne changent presque jamais. */
let decoupage: { lu: number, provinces: Map<number, string>, territoires: Map<number, { nom: string, province: string }> } | null = null
async function lireDecoupage() {
    if (decoupage && Date.now() - decoupage.lu < 3600 * 1000) return decoupage
    const [p, t]: any[][] = await Promise.all([Provinces.findAll({ attributes: ['id', 'province'], raw: true }), Territoires.findAll({ attributes: ['id', 'territoire', 'idprovince'], raw: true })])
    const provinces = new Map<number, string>(p.map((x) => [x.id, x.province]))
    decoupage = { lu: Date.now(), provinces, territoires: new Map(t.map((x) => [x.id, { nom: x.territoire, province: provinces.get(x.idprovince) || '' }])) }
    return decoupage
}

const GENRES: Record<string, { modele: any, champ: string, libelle: string, max: number }> = {
    territoire: { modele: Territoires, champ: 'territoire', libelle: 'Territoire', max: 4 },
    chefferie: { modele: Chefferies, champ: 'chefferie_secteur', libelle: 'Chefferie ou secteur', max: 4 },
    groupement: { modele: Groupements, champ: 'groupement', libelle: 'Groupement', max: 5 },
    village: { modele: Villages, champ: 'village', libelle: 'Village', max: 40 },
}
async function lieuDe(genre: string, x: any): Promise<Lieu | null> {
    const d = await lireDecoupage(), g = GENRES[genre], lat = Number(x.latitude), lon = Number(x.longitude)
    if (!lat || !enRDC(lat, lon)) return null
    let idterritoire = genre === 'territoire' ? x.id : x.idterritoire
    if (genre === 'groupement') idterritoire = ((await Chefferies.findOne({ where: { id: x.idchefferie }, attributes: ['idterritoire'], raw: true })) as any)?.idterritoire
    const t = d.territoires.get(idterritoire), province = t?.province || d.provinces.get(x.idprovince) || null
    return { id: `${genre}-${x.id}`, nom: x[g.champ], detail: [g.libelle, genre === 'territoire' || t?.nom === province ? '' : t?.nom, province].filter(Boolean).join(', '), province, lat, lon }
}
const deVille = ([nom, province, lat, lon]: [string, string, number, number]): Lieu => ({ id: `ville-${cleLieu(nom)}`, nom, detail: `Ville, ${province}`, province, lat, lon })
const vue = (l: Lieu) => ({ id: l.id, nom: l.nom, detail: l.detail })

/** Village le plus proche d'une position (à 1 km près), pour lui donner un nom. La recherche parcourt toute la table : le résultat est gardé. */
const proches = new Map<string, Lieu>()
async function lieuProche(latitude: number, longitude: number): Promise<Lieu> {
    const lat = Math.round(latitude * 100) / 100 + 0, lon = Math.round(longitude * 100) / 100 + 0, connu = proches.get(`${lat},${lon}`)
    if (connu) return connu
    const ici: Lieu = { id: `gps-${lat},${lon}`, nom: 'Votre position', detail: '', province: null, lat, lon }
    const v: any = await Villages.findOne({
        where: { latitude: { [Op.between]: [lat - 0.15, lat + 0.15] }, longitude: { [Op.between]: [lon - 0.15, lon + 0.15] } } as any, raw: true,
        order: [[literal(`POW(latitude - (${Number(lat)}), 2) + POW(longitude - (${Number(lon)}), 2)`), 'ASC']],
    })
    const l = v && (await lieuDe('village', v))
    const lieu = l ? { ...ici, detail: `Près de ${l.nom}, ${l.detail.replace(/^Village, /, '')}`, province: l.province } : ici
    if (proches.size >= 1000) proches.clear()
    proches.set(`${lat},${lon}`, lieu)
    return lieu
}

/** Lieu choisi, ou la phrase qui explique le refus. `compte` : 0 pour un visiteur. */
export async function lieuParId(brut: string, compte: number): Promise<Lieu | string> {
    const gps = brut.match(/^gps-(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/)
    if (gps) {
        const lat = Number(gps[1]), lon = Number(gps[2])
        return enRDC(lat, lon) ? lieuProche(lat, lon) : 'La météo agricole couvre seulement la RD Congo. Cherchez une ville ou un village.'
    }
    const [, genre, cle] = brut.match(/^([a-z]+)-([a-z0-9-]+)$/) || []
    if (genre === 'ville') { const v = villeDe(cle); return v ? deVille(v) : 'Lieu introuvable.' }
    const id = Number(cle)
    if (!Number.isInteger(id) || id < 1) return 'Lieu introuvable.'
    if (genre === 'parcelle') {
        // Une parcelle ne se lit que par son propriétaire : même réponse si elle n'existe pas.
        const p: any = compte && (await Parcelles.findOne({ where: { id, id_user: compte }, raw: true }))
        const lat = Number(p?.gps_latitude), lon = Number(p?.gps_longitude)
        if (!p || !lat || !enRDC(lat, lon)) return 'Parcelle introuvable. Connectez-vous avec le compte à qui elle appartient.'
        const pres = await lieuProche(lat, lon)
        return { ...pres, id: brut, nom: `Parcelle ${p.code_parcelle}`, detail: [p.culture_libre || p.culture, pres.detail].filter(Boolean).join(', ') }
    }
    if (!GENRES[genre]) return 'Lieu introuvable.'
    const x = await GENRES[genre].modele.findOne({ where: { id }, raw: true })
    return (x && (await lieuDe(genre, x))) || 'Lieu introuvable.'
}

/** Lieux dont le nom commence par `q`, les plus probables d'abord ; `ou` : territoire ou province. */
export async function rechercherLieux(q: string, ou = ''): Promise<Lieu[]> {
    if (cleLieu(q).length < 2) return []
    const chercher = async (motif: string) => (await Promise.all(Object.entries(GENRES).map(async ([genre, g]) => {
        const rows: any[] = await g.modele.findAll({ where: { [g.champ]: { [Op.like]: motif } }, order: [[g.champ, 'ASC'], ['id', 'ASC']], limit: ou ? 200 : g.max, raw: true })
        return Promise.all(rows.map((x) => lieuDe(genre, x)))
    }))).flat().filter(Boolean) as Lieu[]
    let tous = [...chercherVilles(q).map(deVille), ...(await chercher(debutDe(q)))]
    if (variantesDe(q) !== debutDe(q)) { const deja = new Set(tous.map((l) => l.id)); tous.push(...(await chercher(variantesDe(q))).filter((l) => !deja.has(l.id) && cleSon(l.nom).startsWith(cleSon(q)))) }
    // Rien au début des noms : on cherche au milieu (« Himbi » dans « Quartier Himbi »).
    if (!tous.length && q.length >= 3) tous = await chercher(`%${debutDe(q)}`)
    // Un nom exact passe avant un nom plus long ; à égalité, ville, territoire, puis village.
    const exact = (l: Lieu) => (cleLieu(l.nom) === cleLieu(q) ? 0 : cleSon(l.nom) === cleSon(q) ? 1 : 2)
    return tous.filter((l) => !ou || `-${cleLieu(l.detail)}`.includes(`-${cleLieu(ou)}`)).map((l, i) => ({ l, i })).sort((a, b) => exact(a.l) - exact(b.l) || a.i - b.i).map(({ l }) => l)
}

export async function bulletinDe(lieu: Lieu) {
    const p = await previsionDe(lieu.lat, lieu.lon), maintenant = Date.now(), dec = decalageDe(lieu.province, lieu.lon)
    const heures = heuresDe(p.serie, dec, maintenant), jours = joursDe(p.serie, lieu.lat, dec, maintenant)
    return { altitude: p.altitude, publiee_le: p.publiee_le, heures, jours, alertes: alertesDe(jours), conseils: conseilsDe(heures, jours) }
}

/** Parcelles d'un compte qui ont une position. */
export async function parcellesDe(compte: number): Promise<{ id: string, nom: string, detail: string }[]> {
    if (!compte) return []
    const rows: any[] = await Parcelles.findAll({ where: { id_user: compte, gps_latitude: { [Op.ne]: null } } as any, attributes: ['id', 'code_parcelle', 'culture', 'culture_libre'], order: [['id', 'DESC']], limit: 30, raw: true })
    return rows.map((p) => ({ id: `parcelle-${p.id}`, nom: `Parcelle ${p.code_parcelle}`, detail: p.culture_libre || p.culture || '' }))
}

export const __controllerMeteo = {
    /** ?q= : début du nom, avec un territoire ou une province après une virgule (« Kitchanga, Masisi »). */
    lieux: async (req: Request, res: Response) => {
        const [q, ou = ''] = String(req.query.q || '').slice(0, 80).split(',').map((x) => x.trim())
        try { return Responder(res, HttpStatusCode.Ok, { rows: (await rechercherLieux(q, ou)).slice(0, 20).map(vue) }) } catch (error) { return echec(res, error, "La recherche n'a pas abouti. Réessayez.") }
    },

    previsions: async (req: Request, res: Response) => {
        try {
            const lieu = await lieuParId(String(req.query.lieu || ''), moi(req))
            if (typeof lieu === 'string') return Responder(res, HttpStatusCode.NotFound, lieu)
            const { altitude, publiee_le, heures, jours, alertes, conseils } = await bulletinDe(lieu)
            return Responder(res, HttpStatusCode.Ok, {
                lieu: { ...vue(lieu), province: lieu.province ? cleLieu(lieu.province) : null, altitude }, publiee_le, libelles: LIBELLE_CIEL,
                maintenant: heures[0] || null, heures: heures.slice(0, 48).map(({ t, ...h }) => h), jours, alertes, conseils,
            })
        } catch (error: any) {
            if (error instanceof ErreurMeteo) return Responder(res, HttpStatusCode.ServiceUnavailable, error.message)
            return echec(res, error, "Les prévisions n'ont pas pu être lues. Réessayez.")
        }
    },

    mesParcelles: async (req: Request, res: Response) => {
        try { return Responder(res, HttpStatusCode.Ok, { rows: await parcellesDe(moi(req)) }) } catch (error) { return echec(res, error, "Vos parcelles n'ont pas pu être lues. Réessayez.") }
    },
}
