/**
 * Météo agricole : règles pures (aucun réseau, aucune base). Reprend la météo de
 * l'ancien backend Hewagri-Backend-meteo, qui envoyait le temps actuel comme
 * prévision du lendemain ; ici, tout vient d'une vraie prévision.
 * Lecture des prévisions : service.meteo.ts ; routes : controller.meteo.ts.
 */

/** Une étape de prévision. `duree` : heures couvertes par `pluie` (1, puis 6). */
export interface Pas { t: number, temp: number, hr: number, vent: number, nuages: number, pluie: number, duree: number, max: number, min: number, orage: boolean, brouillard: boolean }

const H = 3600 * 1000
const rond = (v: number, d = 0) => { const p = 10 ** d; return Math.round(v * p) / p + 0 }
const somme = (l: number[]) => l.reduce((a, b) => a + b, 0)
const moyenne = (l: number[]) => (l.length ? somme(l) / l.length : 0)

/* ------------------------------- Lieux ------------------------------- */

/**
 * Grandes villes : absentes de la table des villages, où « Goma » ou « Bukavu »
 * ne sont que des villages homonymes à des centaines de kilomètres.
 */
export const VILLES_RDC: [string, string, number, number][] = [
    ['Goma', 'Nord-Kivu', -1.68, 29.22], ['Butembo', 'Nord-Kivu', 0.14, 29.29], ['Beni', 'Nord-Kivu', 0.49, 29.47], ['Sake', 'Nord-Kivu', -1.57, 29.04], ['Bukavu', 'Sud-Kivu', -2.51, 28.86], ['Uvira', 'Sud-Kivu', -3.4, 29.14], ['Baraka', 'Sud-Kivu', -4.1, 29.09],
    ['Bunia', 'Ituri', 1.57, 30.25], ['Kisangani', 'Tshopo', 0.52, 25.19], ['Isiro', 'Haut-Uélé', 2.77, 27.62], ['Buta', 'Bas-Uélé', 2.79, 24.73], ['Kindu', 'Maniema', -2.94, 25.92], ['Kalemie', 'Tanganyika', -5.95, 29.19],
    ['Lubumbashi', 'Haut-Katanga', -11.66, 27.48], ['Likasi', 'Haut-Katanga', -10.98, 26.73], ['Kolwezi', 'Lualaba', -10.72, 25.47], ['Kamina', 'Haut-Lomami', -8.74, 24.99], ['Kabinda', 'Lomami', -6.14, 24.49], ['Mwene-Ditu', 'Lomami', -7.01, 23.45],
    ['Mbuji-Mayi', 'Kasaï-Oriental', -6.14, 23.59], ['Kananga', 'Kasaï-Central', -5.9, 22.42], ['Tshikapa', 'Kasaï', -6.42, 20.8], ['Lusambo', 'Sankuru', -4.97, 23.44], ['Kinshasa', 'Kinshasa', -4.33, 15.32], ['Matadi', 'Kongo-Central', -5.82, 13.45], ['Boma', 'Kongo-Central', -5.85, 13.05],
    ['Mbanza-Ngungu', 'Kongo-Central', -5.26, 14.86], ['Kikwit', 'Kwilu', -5.04, 18.82], ['Bandundu', 'Kwilu', -3.32, 17.37], ['Kenge', 'Kwango', -4.81, 17.04], ['Inongo', 'Maï-Ndombe', -1.95, 18.27], ['Mbandaka', 'Équateur', 0.05, 18.26], ['Boende', 'Tshuapa', -0.28, 20.88],
    ['Lisala', 'Mongala', 2.15, 21.52], ['Bumba', 'Mongala', 2.18, 22.47], ['Gemena', 'Sud-Ubangi', 3.25, 19.77], ['Gbadolite', 'Nord-Ubangi', 4.28, 21],
]
export const cleLieu = (v: any) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const chercherVilles = (q: string) => VILLES_RDC.filter(([nom]) => cleLieu(nom).startsWith(cleLieu(q)))
export const villeDe = (cle: string) => VILLES_RDC.find(([nom]) => cleLieu(nom) === cle)
export const enRDC = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= -13.6 && lat <= 5.5 && lon >= 12 && lon <= 31.5
/** Échappe les jokers de LIKE : « % » ne doit pas lister toute la base. */
export const debutDe = (q: string) => `${q.replace(/[\\%_]/g, '\\$&')}%`
/** Kitchanga, Kitshanga, Kichanga : un même nom s'écrit de plusieurs façons. */
export const variantesDe = (q: string) => debutDe(q).replace(/t?[sc]h/gi, '%h')
export const cleSon = (v: any) => cleLieu(v).replace(/t?[sc]h/g, 'ch')

/** Une même localité figure souvent comme village, groupement et chefferie : à moins de 15 km, un seul choix. Une ville ou un territoire au nom exact l'emporte sur ses homonymes. */
export function lieuxDistincts<L extends { id: string, nom: string, lat: number, lon: number }>(q: string, lieux: L[]): L[] {
    const exacts = lieux.filter((l) => cleSon(l.nom) === cleSon(q)), choix: L[] = []
    for (const l of exacts.length ? exacts : lieux) if (!choix.some((x) => cleSon(x.nom) === cleSon(l.nom) && Math.abs(x.lat - l.lat) < 0.14 && Math.abs(x.lon - l.lon) < 0.14)) choix.push(l)
    return exacts.length && /^(ville|territoire)-/.test(choix[0].id) ? choix.slice(0, 1) : choix
}
/** « Kitchanga Masisi », « Masisi, Kitchanga » : essais [lieu, territoire ou province], dans l'ordre. */
export function essaisLieu(texte: string): [string, string][] {
    const [a, b] = texte.split(',').map((x) => x.trim()), mots = a.split(' ')
    if (b) return [[a, b], [b, a]]
    return [[a, ''], ...mots.slice(1, 4).flatMap((_, i): [string, string][] => { const x = mots.slice(0, i + 1).join(' '), y = mots.slice(i + 1).join(' '); return [[x, y], [y, x]] })]
}

/** « à 24 km au nord-ouest de Sake » : repère depuis la ville la plus proche. */
export function repereDe(lat: number, lon: number): string {
    const [km, nom, dy, dx] = VILLES_RDC.map(([n, , a, o]): [number, string, number, number] => [Math.hypot(lat - a, lon - o) * 111, n, lat - a, lon - o]).sort((x, y) => x[0] - y[0])[0]
    const sens = ["à l'est", 'au nord-est', 'au nord', 'au nord-ouest', "à l'ouest", 'au sud-ouest', 'au sud', 'au sud-est'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]
    return `à ${rond(km)} km ${sens} de ${nom}`
}
/** Deux choix écrits pareil ne se distinguent pas : on ajoute leur repère. */
export const distinguer = <L extends { nom: string, detail: string, lat: number, lon: number }>(lieux: L[]): L[] => lieux.map((l) => (lieux.filter((x) => x.nom === l.nom && x.detail === l.detail).length > 1 ? { ...l, detail: `${l.detail}, ${repereDe(l.lat, l.lon)}` } : l))

/** Village absent de la base : la ville ou le territoire cité avec lui (« Kitchanga, Masisi » → Masisi), le dernier écrit d'abord. */
export const replisLieu = (texte: string): string[] => essaisLieu(texte).filter(([, ou]) => ou).map(([nom]) => nom).reverse()
export const estVilleOuTerritoire = (nom: string, l: { id: string, nom: string }) => /^(ville|territoire)-/.test(l.id) && cleSon(l.nom) === cleSon(nom)

/** L'ouest du pays vit à UTC+1, l'est à UTC+2. Sans province connue, la longitude départage. */
const OUEST = new Set(['kinshasa', 'kongo-central', 'kwango', 'kwilu', 'mai-ndombe', 'equateur', 'mongala', 'nord-ubangi', 'sud-ubangi', 'tshuapa'])
export const decalageDe = (province: string | null | undefined, lon: number) => (province ? (OUEST.has(cleLieu(province)) ? 1 : 2) : lon < 21 ? 1 : 2)

/* ----------------------------- Prévision ----------------------------- */

/** Réponse « complete » de MET Norway → étapes simples. Une étape illisible est ignorée. */
export function lireSerie(brut: any): Pas[] {
    const serie = Array.isArray(brut?.properties?.timeseries) ? brut.properties.timeseries : []
    const pas: Pas[] = []
    for (const s of serie) {
        const t = Date.parse(s?.time), d = s?.data?.instant?.details, p = s?.data?.next_1_hours || s?.data?.next_6_hours
        if (!Number.isFinite(t) || !d || !p || !Number.isFinite(d.air_temperature)) continue
        const duree = s.data.next_1_hours ? 1 : 6, x = p.details || {}, code = String(p.summary?.symbol_code || '')
        pas.push({
            t, temp: d.air_temperature, hr: Number(d.relative_humidity) || 0, vent: (Number(d.wind_speed) || 0) * 3.6, nuages: Number(d.cloud_area_fraction) || 0, pluie: Math.max(0, Number(x.precipitation_amount) || 0), duree,
            max: duree === 6 && Number.isFinite(x.air_temperature_max) ? x.air_temperature_max : d.air_temperature, min: duree === 6 && Number.isFinite(x.air_temperature_min) ? x.air_temperature_min : d.air_temperature,
            orage: /thunder/.test(code), brouillard: code === 'fog',
        })
    }
    return pas.sort((a, b) => a.t - b.t)
}

export type Ciel = 'orage' | 'forte_pluie' | 'pluie' | 'averses' | 'brouillard' | 'couvert' | 'eclaircies' | 'soleil'
export const LIBELLE_CIEL: Record<Ciel, string> = { orage: 'Orages', forte_pluie: 'Fortes pluies', pluie: 'Pluie', averses: 'Quelques averses', brouillard: 'Brouillard', couvert: 'Nuageux', eclaircies: 'Éclaircies', soleil: 'Ensoleillé' }
const cielDe = (pluie: number, nuages: number, orage: boolean, brouillard: boolean, seuils: [number, number, number]): Ciel =>
    orage ? 'orage' : pluie >= seuils[2] ? 'forte_pluie' : pluie >= seuils[1] ? 'pluie' : pluie >= seuils[0] ? 'averses' : brouillard ? 'brouillard' : nuages >= 70 ? 'couvert' : nuages >= 30 ? 'eclaircies' : 'soleil'

export interface Heure { t: number, heure: number, date: string, temp: number, hr: number, vent: number, pluie: number, ciel: Ciel }
export interface Jour { date: string, max: number, min: number, pluie: number, vent: number, hr_jour: number | null, ciel: Ciel, complet: boolean, et0: number | null }

const dateLocale = (t: number, dec: number) => new Date(t + dec * H).toISOString().slice(0, 10)
const heureLocale = (t: number, dec: number) => new Date(t + dec * H).getUTCHours()

/** Heures à venir, l'heure en cours comprise, tant que la prévision est horaire. */
export const heuresDe = (serie: Pas[], dec: number, maintenant: number): Heure[] => serie.filter((p) => p.duree === 1 && p.t + H > maintenant).map((p) => ({
    t: p.t, heure: heureLocale(p.t, dec), date: dateLocale(p.t, dec), temp: rond(p.temp), hr: rond(p.hr), vent: rond(p.vent), pluie: rond(p.pluie, 1), ciel: cielDe(p.pluie, p.nuages, p.orage, p.brouillard, [0.1, 1, 5]),
}))

/** Évapotranspiration de référence (mm/jour), formule de Hargreaves (FAO 56) : températures et latitude suffisent. */
export function et0Hargreaves(max: number, min: number, lat: number, date: string): number {
    const j = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.UTC(Number(date.slice(0, 4)), 0, 0)) / (24 * H)), phi = (lat * Math.PI) / 180
    const dr = 1 + 0.033 * Math.cos((2 * Math.PI * j) / 365), delta = 0.409 * Math.sin((2 * Math.PI * j) / 365 - 1.39), ws = Math.acos(-Math.tan(phi) * Math.tan(delta))
    const ra = ((24 * 60) / Math.PI) * 0.082 * dr * (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws))
    return Math.max(0, 0.0023 * 0.408 * ra * ((max + min) / 2 + 17.8) * Math.sqrt(Math.max(0, max - min)))
}

/** Regroupe par jour local. Une étape de 6 heures à cheval sur minuit partage sa pluie entre les deux jours. */
export function joursDe(serie: Pas[], lat: number, dec: number, maintenant: number): Jour[] {
    const jours = new Map<string, { heures: number, pluie: number, max: number, min: number, vents: number[], hr: number[], nuages: number[], orage: boolean, brume: number }>()
    for (const p of serie) {
        for (let h = 0; h < p.duree; h++) {
            const t = p.t + h * H
            if (t + H <= maintenant) continue
            const cle = dateLocale(t, dec), hl = heureLocale(t, dec)
            const j = jours.get(cle) || { heures: 0, pluie: 0, max: -99, min: 99, vents: [], hr: [], nuages: [], orage: false, brume: 0 }
            j.heures++; j.pluie += p.pluie / p.duree; j.max = Math.max(j.max, p.max); j.min = Math.min(j.min, p.min); j.vents.push(p.vent); j.orage = j.orage || p.orage
            if (p.brouillard) j.brume++
            if (hl >= 7 && hl < 18) { j.nuages.push(p.nuages); if (hl >= 9) j.hr.push(p.hr) }
            jours.set(cle, j)
        }
    }
    const aujourdhui = dateLocale(maintenant, dec)
    return Array.from(jours.entries()).filter(([d, j]) => d === aujourdhui || j.heures >= 18).map(([date, j]) => {
        const complet = j.heures >= 23
        return {
            date, max: rond(j.max), min: rond(j.min), pluie: rond(j.pluie, 1), vent: rond(Math.max(...j.vents)), hr_jour: j.hr.length ? rond(moyenne(j.hr)) : null,
            ciel: cielDe(j.pluie, moyenne(j.nuages.length ? j.nuages : [50]), j.orage, j.brume >= 6, [1, 5, 25]), complet, et0: complet ? rond(et0Hargreaves(j.max, j.min, lat, date), 1) : null,
        }
    })
}

/* ------------------------------ Conseils ------------------------------ */

export type Avis = 'favorable' | 'prudence' | 'defavorable'
export interface Conseil { cle: 'traitement' | 'semis' | 'eau' | 'sechage' | 'maladies', titre: string, avis: Avis, resume: string, detail: string, creneaux?: { date: string, de: number, a: number }[] }
export interface Alerte { cle: string, niveau: 'attention' | 'danger', dates: string[], titre: string, conseil: string }

/** Seuils réglables dans l'administration (helper.reglagesmeteo.ts) : mm par jour, km/h et °C. */
export interface Seuils { pluie_attention: number, pluie_danger: number, vent: number, chaleur: number, froid: number, traitement_vent: number, traitement_temp: number }
export const SEUILS_DEFAUT: Seuils = { pluie_attention: 30, pluie_danger: 50, vent: 40, chaleur: 35, froid: 5, traitement_vent: 15, traitement_temp: 30 }
const SANS_PLUIE_H = 4

/** Heures de jour où pulvériser : vent faible, pas trop chaud, pas de pluie dans les 4 heures. Au moins 2 heures de suite. */
export function creneauxTraitement(heures: Heure[], s: Seuils = SEUILS_DEFAUT): { date: string, de: number, a: number }[] {
    const bon = heures.map((h, i) => {
        const suite = heures.slice(i, i + SANS_PLUIE_H)
        return suite.length === SANS_PLUIE_H && h.heure >= 6 && h.heure < 18 && h.vent <= s.traitement_vent && h.temp <= s.traitement_temp && somme(suite.map((x) => x.pluie)) < 0.5
    })
    const creneaux: { date: string, de: number, a: number }[] = []
    for (let i = 0; i < heures.length; i++) {
        if (!bon[i]) continue
        let j = i
        while (bon[j + 1] && heures[j + 1].date === heures[i].date) j++
        if (j > i) creneaux.push({ date: heures[i].date, de: heures[i].heure, a: heures[j].heure + 1 })
        i = j
    }
    return creneaux
}

/** Règle de Hutton (mildiou) : deux jours de suite à 10 °C ou plus, avec 6 heures d'air saturé (90 % ou plus). */
export function risqueMildiou(heures: Heure[]): boolean | null {
    if (heures.length < 48) return null
    return [heures.slice(0, 24), heures.slice(24, 48)].every((j) => Math.min(...j.map((h) => h.temp)) >= 10 && moyenne(j.map((h) => h.temp)) <= 24 && j.filter((h) => h.hr >= 90).length >= 6)
}

export function conseilsDe(heures: Heure[], jours: Jour[], s: Seuils = SEUILS_DEFAUT): Conseil[] {
    const liste: Conseil[] = [], pleins = jours.filter((j) => j.complet)
    if (heures.length >= 12) {
        const c = creneauxTraitement(heures, s)
        liste.push({
            cle: 'traitement', titre: 'Traiter les cultures', avis: c.length ? 'favorable' : 'defavorable', creneaux: c.slice(0, 5),
            resume: c.length ? 'De bons moments pour pulvériser sont prévus.' : 'Aucun bon moment pour pulvériser dans les deux jours.',
            detail: c.length ? "Vent faible et pas de pluie dans les 4 heures. Portez des protections et respectez la dose de l'étiquette." : 'Le vent, la chaleur ou la pluie feraient perdre le produit. Attendez.',
        })
    }
    const trois = pleins.slice(0, 3)
    if (trois.length === 3) {
        const eau = rond(somme(trois.map((j) => j.pluie))), forte = trois.find((j) => j.pluie >= 40)
        liste.push({
            cle: 'semis', titre: 'Semer ou repiquer', avis: forte ? 'defavorable' : eau >= 20 ? 'favorable' : 'prudence',
            resume: forte ? 'De très fortes pluies peuvent emporter les graines.' : eau >= 20 ? `Environ ${eau} mm de pluie en 3 jours : le sol devrait être assez humide.` : `Seulement ${eau} mm de pluie prévus en 3 jours.`,
            detail: forte ? 'Attendez que ces pluies soient passées.' : eau >= 20 ? 'Semez si la saison convient à votre culture et si le sol ne colle pas aux outils.' : 'Semez seulement si le sol est déjà humide en profondeur, ou si vous pouvez arroser.',
        })
    }
    const cinq = pleins.slice(0, 5)
    if (cinq.length === 5) {
        const pluie = somme(cinq.map((j) => j.pluie)), besoin = somme(cinq.map((j) => j.et0 || 0)), manque = rond(besoin - pluie)
        liste.push({
            cle: 'eau', titre: 'Arroser', avis: manque <= 5 ? 'favorable' : manque <= 15 ? 'prudence' : 'defavorable',
            resume: manque <= 5 ? 'La pluie prévue devrait couvrir les besoins.' : `Il manquerait environ ${manque} litres par m² sur 5 jours.`,
            detail: `Pluie prévue : ${rond(pluie)} mm. Eau perdue par le sol et les plantes : environ ${rond(besoin)} mm. ${manque <= 5 ? "Vérifiez que l'eau s'évacue bien." : 'Arrosez tôt le matin ou le soir, surtout les légumes et les jeunes plants.'}`,
        })
    }
    if (trois.length === 3) {
        const secs = trois.filter((j) => j.pluie < 1 && j.hr_jour !== null && j.hr_jour < 70), presque = trois.filter((j) => j.pluie < 1)
        liste.push({
            cle: 'sechage', titre: 'Sécher la récolte', avis: secs.length >= 2 ? 'favorable' : secs.length || presque.length ? 'prudence' : 'defavorable',
            resume: secs.length >= 2 ? `${secs.length} jours secs sur les 3 prochains.` : secs.length || presque.length ? "Peu de pluie, mais l'air reste humide ou le temps change." : 'De la pluie est prévue chaque jour.',
            detail: secs.length >= 2 ? 'Étalez les grains en couche fine sur une bâche et remuez-les souvent.' : 'Gardez une bâche prête, séchez sous abri et ne stockez pas des grains encore humides : ils moisissent.',
        })
    }
    const mildiou = risqueMildiou(heures)
    if (mildiou !== null) {
        liste.push({
            cle: 'maladies', titre: 'Surveiller les maladies', avis: mildiou ? 'prudence' : 'favorable',
            resume: mildiou ? 'Temps favorable au mildiou de la pomme de terre et de la tomate.' : 'Pas de temps particulièrement favorable au mildiou.',
            detail: mildiou ? "L'air restera très humide deux jours de suite. Regardez le dessous des feuilles et retirez les plants atteints." : 'Continuez à regarder vos plants une ou deux fois par semaine.',
        })
    }
    return liste
}

/** Une alerte par danger, avec ses jours. Au-delà de 5 jours la prévision est trop peu sûre pour alerter. */
export function alertesDe(jours: Jour[], s: Seuils = SEUILS_DEFAUT): Alerte[] {
    const a: Alerte[] = [], proches = jours.slice(0, 6)
    const ajouter = (cle: string, niveau: Alerte['niveau'], touche: (j: Jour) => boolean, titre: (l: Jour[]) => string, conseil: string) => {
        const l = proches.filter(touche)
        if (l.length) a.push({ cle, niveau, dates: l.map((j) => j.date), titre: titre(l), conseil })
    }
    const jusqua = (l: Jour[], v: (j: Jour) => number) => `${l.length > 1 ? "jusqu'à " : ''}${rond(Math.max(...l.map(v)))}`
    ajouter('pluie', 'danger', (j) => j.pluie >= s.pluie_danger, (l) => `Très fortes pluies : ${jusqua(l, (j) => j.pluie)} mm`, "Risque d'inondation et d'éboulement. Dégagez les rigoles, mettez récoltes et bêtes à l'abri.")
    ajouter('pluie', 'attention', (j) => j.pluie >= s.pluie_attention && j.pluie < s.pluie_danger, (l) => `Fortes pluies : ${jusqua(l, (j) => j.pluie)} mm`, "Ouvrez les rigoles et n'épandez pas d'engrais ces jours-là.")
    ajouter('orage', 'attention', (j) => j.ciel === 'orage', () => 'Orages possibles', "Ne restez pas au champ ni sous un arbre pendant l'orage.")
    ajouter('vent', 'attention', (j) => j.vent >= s.vent, (l) => `Vent fort : ${jusqua(l, (j) => j.vent)} km/h`, 'Tuteurez les bananiers et les tomates.')
    ajouter('chaleur', 'attention', (j) => j.max >= s.chaleur, (l) => `Forte chaleur : ${jusqua(l, (j) => j.max)} °C`, "Arrosez le soir, donnez de l'eau et de l'ombre aux animaux.")
    ajouter('froid', 'attention', (j) => j.min <= s.froid, (l) => `Nuits froides : ${Math.min(...l.map((j) => j.min))} °C`, 'Couvrez les pépinières et les jeunes plants le soir.')
    const semaine = jours.filter((j) => j.complet).slice(0, 7)
    if (semaine.length === 7 && somme(semaine.map((j) => j.pluie)) < 5) a.push({ cle: 'secheresse', niveau: 'attention', dates: [], titre: 'Semaine presque sans pluie', conseil: "Paillez le sol et gardez l'eau pour les cultures les plus fragiles." })
    return a
}
