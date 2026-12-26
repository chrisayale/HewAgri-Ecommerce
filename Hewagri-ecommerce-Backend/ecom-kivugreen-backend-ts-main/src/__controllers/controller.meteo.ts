/**
 * Espace météo agricole de la boutique (/meteo).
 *  - visiteurs : recherche d'un lieu, prévisions et conseils ;
 *  - compte connecté : ses propres parcelles.
 *  - assistant WhatsApp : rechercherLieux, lieuParId et bulletinDe (service.assistant.ts) ;
 *  - administration (/meteo/admin) : ouverture, seuils d'alerte, messages officiels, essai d'un lieu.
 * Règles : helper.meteo.ts ; prévisions : service.meteo.ts.
 */
import { Request, Response } from 'express'
import { literal, Op } from 'sequelize'
import { log } from 'console'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { alertesDe, chercherVilles, cleLieu, cleSon, conseilsDe, debutDe, decalageDe, enRDC, heuresDe, joursDe, LIBELLE_CIEL, SEUILS_DEFAUT, variantesDe, villeDe, VILLES_RDC } from '../__helpers/helper.meteo'
import { BORNES, messagesPour, messageVue, statutMessage, validerMessage, validerSeuils } from '../__helpers/helper.reglagesmeteo'
import { choisirVarietes, conseilsCulture, Culture, cultureDe, cultureDeParcelle, CULTURES, periodeSemis, saisonDe, SOURCE_CULTURES } from '../__helpers/helper.meteoculture'
import { varietesDe } from './controller.intrants'
import { ErreurMeteo, previsionDe, santeMeteo } from '../__services/service.meteo'
import { oublierReglagesMeteo, reglagesMeteo } from '../__services/service.reglagesmeteo'
import { MessagesMeteo, ReglagesMeteo } from '../__models/model.meteo'
import { Chefferies } from '../__models/model.chefferies'
import { Groupements } from '../__models/model.groupements'
import { Parcelles } from '../__models/model.parcelles'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { Villages } from '../__models/model.villages'

/** « patate » désigne la pomme de terre dans les parcelles : on écrit le vrai nom. */
const nomCulture = (p: any): string => p.culture_libre || cultureDe(cultureDeParcelle(p.culture, null))?.nom || p.culture
const moi = (req: Request) => Number((req as any).currentuser?.__id) || 0
const echec = (res: Response, error: any, message: string) => { log(error?.message || error); return Responder(res, HttpStatusCode.InternalServerError, message) }

export interface Lieu { id: string, nom: string, detail: string, province: string | null, lat: number, lon: number, culture?: string | null }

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
    const libelle = genre === 'village' ? { ville: 'Ville', quartier: 'Quartier' }[x.type_localite as string] || g.libelle : g.libelle
    const t = d.territoires.get(idterritoire), province = t?.province || d.provinces.get(x.idprovince) || null
    return { id: `${genre}-${x.id}`, nom: x[g.champ], detail: [libelle, genre === 'territoire' || t?.nom === province || t?.nom === x[g.champ] ? '' : t?.nom, province].filter(Boolean).join(', '), province, lat, lon }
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
    const lieu = l ? { ...ici, detail: `Près de ${l.nom}, ${l.detail.replace(/^(Village|Ville|Quartier), /, '')}`, province: l.province } : ici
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
        return { ...pres, id: brut, nom: `Parcelle ${p.code_parcelle}`, culture: cultureDeParcelle(p.culture, p.culture_libre), detail: [nomCulture(p), pres.detail].filter(Boolean).join(', ') }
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
    // Une grande ville est aussi un territoire et une localité de la base : on ne la propose qu'une fois.
    tous = tous.filter((l, i) => !tous.slice(0, i).some((v) => v.detail.startsWith('Ville, ') && cleLieu(v.nom) === cleLieu(l.nom) && Math.abs(v.lat - l.lat) < 0.25 && Math.abs(v.lon - l.lon) < 0.25))
    if (variantesDe(q) !== debutDe(q)) { const deja = new Set(tous.map((l) => l.id)); tous.push(...(await chercher(variantesDe(q))).filter((l) => !deja.has(l.id) && cleSon(l.nom).startsWith(cleSon(q)))) }
    // Rien au début des noms : on cherche au milieu (« Himbi » dans « Quartier Himbi »).
    if (!tous.length && q.length >= 3) tous = await chercher(`%${debutDe(q)}`)
    // Un nom exact passe avant un nom plus long ; à égalité, ville, territoire, puis village.
    const exact = (l: Lieu) => (cleLieu(l.nom) === cleLieu(q) ? 0 : cleSon(l.nom) === cleSon(q) ? 1 : 2)
    return tous.filter((l) => !ou || `-${cleLieu(l.detail)}`.includes(`-${cleLieu(ou)}`)).map((l, i) => ({ l, i })).sort((a, b) => exact(a.l) - exact(b.l) || a.i - b.i).map(({ l }) => l)
}

/** `essai` : l'administration peut lire un lieu même quand la météo est fermée. */
export async function bulletinDe(lieu: Lieu, essai = false) {
    const r = await reglagesMeteo()
    if (!r.actif && !essai) throw new ErreurMeteo('La météo est fermée pour le moment. Revenez plus tard.')
    const p = await previsionDe(lieu.lat, lieu.lon), maintenant = Date.now(), dec = decalageDe(lieu.province, lieu.lon)
    const heures = heuresDe(p.serie, dec, maintenant), jours = joursDe(p.serie, lieu.lat, dec, maintenant)
    return { date: new Date(maintenant + dec * 3600e3).toISOString().slice(0, 10), pluie_forte: r.seuils.pluie_attention, altitude: p.altitude, publiee_le: p.publiee_le, heures, jours, alertes: alertesDe(jours, r.seuils), conseils: conseilsDe(heures, jours, r.seuils), messages: messagesPour(r.messages, lieu.province, maintenant) }
}
/** Prévision, saison et variétés pour une culture : le site et l'assistant WhatsApp disent la même chose. */
export async function conseilsPour(lieu: Lieu, c: Culture) {
    // Sans catalogue, les conseils restent utiles : on les donne quand même.
    const [b, varietes] = await Promise.all([bulletinDe(lieu), c.categorie ? varietesDe(c.categorie).catch((e) => { log(e?.message || e); return null }) : []])
    const saison = saisonDe(b.date, lieu.province)
    return {
        culture: { cle: c.cle, nom: c.nom, article: c.article, validee: Boolean(c.fiche) }, saison, periode: c.fiche && saison.validee ? periodeSemis(c.fiche, b.date) : null,
        conseils: conseilsCulture(c, { base: b.conseils, heures: b.heures, jours: b.jours, date: b.date, altitude: b.altitude, province: lieu.province, pluie_forte: b.pluie_forte }),
        guide: c.fiche?.guide || [], source: c.fiche ? SOURCE_CULTURES : null,
        semences: { conseil: c.fiche?.semence || null, au_catalogue: varietes ? varietes.length : null, ...choisirVarietes(varietes || [], { province: lieu.province, altitude: b.altitude }) },
    }
}

/** Parcelles d'un compte qui ont une position. */
export async function parcellesDe(compte: number): Promise<{ id: string, nom: string, detail: string }[]> {
    if (!compte) return []
    const rows: any[] = await Parcelles.findAll({ where: { id_user: compte, gps_latitude: { [Op.ne]: null } } as any, attributes: ['id', 'code_parcelle', 'culture', 'culture_libre'], order: [['id', 'DESC']], limit: 30, raw: true })
    return rows.map((p) => ({ id: `parcelle-${p.id}`, nom: `Parcelle ${p.code_parcelle}`, detail: nomCulture(p) || '' }))
}

/** Provinces proposées pour un message : celles des villages et celles des grandes villes, qui n'ont pas toujours le même découpage. */
async function nomsProvinces(): Promise<string[]> {
    const noms = new Map<string, string>()
    for (const p of [...Array.from((await lireDecoupage()).provinces.values()), ...VILLES_RDC.map((v) => v[1])]) if (p && !noms.has(cleLieu(p))) noms.set(cleLieu(p), p)
    return Array.from(noms.values()).sort((a, b) => a.localeCompare(b, 'fr'))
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
            const { date, altitude, publiee_le, heures, jours, alertes, conseils, messages } = await bulletinDe(lieu)
            return Responder(res, HttpStatusCode.Ok, {
                lieu: { ...vue(lieu), province: lieu.province ? cleLieu(lieu.province) : null, altitude }, publiee_le, libelles: LIBELLE_CIEL, saison: saisonDe(date, lieu.province), culture: lieu.culture || null, cultures: CULTURES.map((c) => ({ cle: c.cle, nom: c.nom, validee: Boolean(c.fiche) })),
                maintenant: heures[0] || null, heures: heures.slice(0, 48).map(({ t, ...h }) => h), jours, alertes, conseils, messages,
            })
        } catch (error: any) {
            if (error instanceof ErreurMeteo) return Responder(res, HttpStatusCode.ServiceUnavailable, error.message)
            return echec(res, error, "Les prévisions n'ont pas pu être lues. Réessayez.")
        }
    },

    /** ?lieu=&culture= : la même prévision, lue pour une culture, avec la période de semis et les variétés adaptées. */
    culture: async (req: Request, res: Response) => {
        const c = cultureDe(req.query.culture)
        if (!c) return Responder(res, HttpStatusCode.NotFound, 'Culture inconnue. Choisissez-la dans la liste.')
        try {
            const lieu = await lieuParId(String(req.query.lieu || ''), moi(req))
            if (typeof lieu === 'string') return Responder(res, HttpStatusCode.NotFound, lieu)
            return Responder(res, HttpStatusCode.Ok, await conseilsPour(lieu, c))
        } catch (error: any) {
            if (error instanceof ErreurMeteo) return Responder(res, HttpStatusCode.ServiceUnavailable, error.message)
            return echec(res, error, "Les conseils de cette culture n'ont pas pu être lus. Réessayez.")
        }
    },

    mesParcelles: async (req: Request, res: Response) => {
        try { return Responder(res, HttpStatusCode.Ok, { rows: await parcellesDe(moi(req)) }) } catch (error) { return echec(res, error, "Vos parcelles n'ont pas pu être lues. Réessayez.") }
    },

    /* -------------------------- Administration -------------------------- */

    adminEtat: async (_req: Request, res: Response) => {
        try {
            const [r, ligne, messages, provinces]: any[] = await Promise.all([reglagesMeteo(), ReglagesMeteo.findOne({ where: { id: 1 }, attributes: ['updatedAt'], raw: true }), MessagesMeteo.findAll({ order: [['id', 'DESC']], limit: 100, raw: true }), nomsProvinces()])
            return Responder(res, HttpStatusCode.Ok, {
                actif: r.actif, seuils: r.seuils, seuils_origine: SEUILS_DEFAUT, bornes: BORNES, modifie_le: ligne?.updatedAt || null, provinces, sante: santeMeteo(),
                messages: messages.map(messageVue).map((m: any) => ({ ...m, statut: statutMessage(m) })),
            })
        } catch (error) { return echec(res, error, 'La gestion de la météo ne peut pas être chargée.') }
    },

    /** Ce que voit un agriculteur pour ce lieu, avec les réglages en cours. */
    adminEssai: async (req: Request, res: Response) => {
        try {
            const lieu = await lieuParId(String(req.query.lieu || ''), 0)
            if (typeof lieu === 'string') return Responder(res, HttpStatusCode.NotFound, lieu)
            const { publiee_le, heures, jours, alertes, conseils, messages } = await bulletinDe(lieu, true)
            return Responder(res, HttpStatusCode.Ok, { lieu: vue(lieu), publiee_le, libelles: LIBELLE_CIEL, maintenant: heures[0] || null, jours: jours.slice(0, 5), alertes, conseils, messages })
        } catch (error: any) {
            if (error instanceof ErreurMeteo) return Responder(res, HttpStatusCode.ServiceUnavailable, error.message)
            return echec(res, error, "L'essai n'a pas abouti.")
        }
    },

    adminOuvrir: async (req: Request, res: Response) => {
        if (typeof req.body?.actif !== 'boolean') return Responder(res, HttpStatusCode.NotAcceptable, 'Choisissez ouvrir ou fermer.')
        try {
            await ReglagesMeteo.upsert({ id: 1, actif: req.body.actif, modifie_par: moi(req) })
            oublierReglagesMeteo()
            return Responder(res, HttpStatusCode.Ok, req.body.actif ? 'La météo est ouverte.' : 'La météo est fermée.')
        } catch (error) { return echec(res, error, "Le réglage n'a pas été enregistré.") }
    },

    adminSeuils: async (req: Request, res: Response) => {
        const v = validerSeuils(req.body)
        if ('erreur' in v) return Responder(res, HttpStatusCode.NotAcceptable, v.erreur)
        try {
            await ReglagesMeteo.upsert({ id: 1, seuils: v.seuils, modifie_par: moi(req) })
            oublierReglagesMeteo()
            return Responder(res, HttpStatusCode.Ok, 'Seuils enregistrés.')
        } catch (error) { return echec(res, error, "Les seuils n'ont pas été enregistrés.") }
    },

    /** Crée un message, ou modifie celui de l'adresse (:id). Un message arrêté puis modifié repart. */
    adminMessage: async (req: Request, res: Response) => {
        try {
            const v = validerMessage(req.body, await nomsProvinces())
            if ('erreur' in v) return Responder(res, HttpStatusCode.NotAcceptable, v.erreur)
            if (v.champs.fin.getTime() <= Date.now()) return Responder(res, HttpStatusCode.NotAcceptable, 'La fin est déjà passée.')
            const champs = { ...v.champs, arrete: false, modifie_par: moi(req) }
            const m = req.params.id ? await MessagesMeteo.findOne({ where: { id: Number(req.params.id) || 0 } }) : null
            if (req.params.id && !m) return Responder(res, HttpStatusCode.NotFound, 'Message introuvable.')
            if (m) await m.update(champs); else await MessagesMeteo.create(champs)
            oublierReglagesMeteo()
            return Responder(res, HttpStatusCode.Ok, 'Message enregistré.')
        } catch (error) { return echec(res, error, "Le message n'a pas été enregistré.") }
    },

    adminArreter: async (req: Request, res: Response) => {
        try {
            const m = await MessagesMeteo.findOne({ where: { id: Number(req.params.id) || 0 } })
            if (!m) return Responder(res, HttpStatusCode.NotFound, 'Message introuvable.')
            await m.update({ arrete: true, modifie_par: moi(req) })
            oublierReglagesMeteo()
            return Responder(res, HttpStatusCode.Ok, 'Message retiré.')
        } catch (error) { return echec(res, error, "Le message n'a pas été retiré.") }
    },
}
