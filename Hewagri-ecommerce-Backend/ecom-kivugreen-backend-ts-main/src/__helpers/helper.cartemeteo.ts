/**
 * Cartes météo envoyées en image sur WhatsApp : dessin SVG (aucun accès réseau ni base).
 * Le texte devient des tracés Montserrat : même rendu partout, sans police à installer.
 * Conversion en JPEG et photos : service.cartemeteo.ts. Version écrite : helper.assistant.ts.
 */
import { readFileSync } from 'fs'
import opentype from 'opentype.js'
import type { ConseilsPour } from './helper.assistant'
import { Alerte, Avis, Ciel, Conseil, Heure, Jour, LIBELLE_CIEL } from './helper.meteo'
import { Culture, Saison } from './helper.meteoculture'
import { LOGO_BLANC, LOGO_COULEURS } from './helper.logohewagri'

export interface Carte { svg: string, l: number, h: number }
export const LARGEUR = 1080
const M = 60, UTILE = LARGEUR - 2 * M
const C = { vert: '#048343', sombre: '#03592e', feuille: '#5fc04f', encre: '#14241b', gris: '#4d5f55', trait: '#d9e4dc', fond: '#eff6f0', pluie: '#1c74b8', orange: '#ff7323', blanc: '#ffffff' }

/* ------------------------------- Texte ------------------------------- */

type Graisse = 500 | 600 | 700 | 800
const polices = new Map<Graisse, opentype.Font>()
function police(g: Graisse) {
    if (!polices.has(g)) {
        const b = readFileSync(require.resolve(`@fontsource/montserrat/files/montserrat-latin-${g}-normal.woff`))
        polices.set(g, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
    }
    return polices.get(g)!
}
/** Espaces fines remplacées, emojis et signes absents de la police retirés. */
const propre = (t: any) => Array.from(String(t ?? '').replace(/[\s\u00a0\u202f]+/g, ' ')).filter((c) => c === ' ' || police(600).charToGlyphIndex(c) > 0).join('').trim()
export const mesure = (t: string, taille: number, g: Graisse) => police(g).getAdvanceWidth(t, taille)
export function lignes(texte: any, taille: number, g: Graisse, max: number, maxLignes = 99): string[] {
    const l: string[] = []
    for (const mot of propre(texte).split(' ').filter(Boolean)) {
        const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot
        if (l.length && mesure(essai, taille, g) <= max) l[l.length - 1] = essai
        else l.push(mot)
    }
    // Un signe (« : ») ou une unité (« °C ») ne commence jamais une ligne.
    for (let i = 1; i < l.length; i++) if (/^([:;!?»%]|°C|(mm|cm|m|kg|g|jours?|km\/h)(?![\p{L}]))/u.test(l[i])) { const mots = l[i - 1].split(' '); if (mots.length > 1) { l[i] = `${mots.pop()} ${l[i]}`; l[i - 1] = mots.join(' ') } }
    if (l.length <= maxLignes) return l
    let fin = l[maxLignes - 1]
    while (fin && mesure(`${fin}…`, taille, g) > max) fin = fin.slice(0, -1)
    return [...l.slice(0, maxLignes - 1), `${fin.trim()}…`]
}
type Ancre = 'gauche' | 'centre' | 'droite'
function ecrit(t: any, x: number, y: number, taille: number, g: Graisse, couleur: string, ancre: Ancre = 'gauche') {
    const s = propre(t); if (!s) return ''
    const l = mesure(s, taille, g), x0 = ancre === 'centre' ? x - l / 2 : ancre === 'droite' ? x - l : x
    return `<path fill="${couleur}" d="${police(g).getPath(s, x0, y, taille).toPathData(1)}"/>`
}
/** Taille la plus grande qui tient sur une ligne. */
const ajuste = (t: string, g: Graisse, max: number, taille: number, mini: number) => { let s = taille; while (s > mini && mesure(propre(t), s, g) > max) s -= 2; return s }

/** Dessin de haut en bas : `y` est le bas de ce qui est déjà posé. */
class Feuille {
    y = 0; corps: string[] = []
    pose(s: string) { this.corps.push(s) }
    texte(t: any, o: { x?: number, max?: number, taille: number, g?: Graisse, couleur?: string, pas?: number, maxLignes?: number }) {
        const { x = M, taille, g = 500, couleur = C.encre, pas = 1.32 } = o
        for (const l of lignes(t, taille, g, o.max ?? LARGEUR - M - x, o.maxLignes)) { this.y += taille * pas; this.pose(ecrit(l, x, this.y - taille * 0.28, taille, g, couleur)) }
    }
    trait(avant: number, apres: number, x = M) { this.y += avant; this.pose(`<rect x="${x}" y="${this.y}" width="${LARGEUR - M - x}" height="2" fill="${C.trait}"/>`); this.y += 2 + apres }
    fini(): Carte { const h = Math.ceil(this.y); return { l: LARGEUR, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${LARGEUR}" height="${h}" viewBox="0 0 ${LARGEUR} ${h}"><rect width="100%" height="100%" fill="#fff"/>${this.corps.join('')}</svg>` } }
}
const image = (src: string, x: number, y: number, l: number, h: number, plus = '') => `<image x="${x}" y="${y}" width="${l}" height="${h}" xlink:href="${src}" ${plus}/>`

/* ------------------------------- Icônes ------------------------------- */

/** Nuage, soleil et pluie, dessinés sur une grille de 64. */
export function icone(ciel: Ciel, x: number, y: number, t: number, clair = false): string {
    const nuage = clair ? '#ffffff' : '#9fb3a8', sombre = clair ? '#d5e6db' : '#6f857a', goutte = clair ? '#a9dcff' : C.pluie, jaune = '#ffb52e'
    const N = (c: string, dy = 0) => `<path transform="translate(0 ${dy})" fill="${c}" d="M18 44a12 12 0 0 1-1.6-23.9A16 16 0 0 1 47 22.6 10.8 10.8 0 0 1 46.500 44z"/>`
    const soleil = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${jaune}"/><g stroke="${jaune}" stroke-width="3.600" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return `<path d="M${(cx + c * (r + 5)).toFixed(1)} ${(cy + s * (r + 5)).toFixed(1)}L${(cx + c * (r + 10)).toFixed(1)} ${(cy + s * (r + 10)).toFixed(1)}"/>` }).join('')}</g>`
    const gouttes = (xs: number[], l = 9) => `<g stroke="${goutte}" stroke-width="4" stroke-linecap="round">${xs.map((g, i) => `<path d="M${g} ${46 + (i % 2) * 3}l-3 ${l}"/>`).join('')}</g>`
    const d: Record<Ciel, string> = {
        soleil: soleil(32, 32, 13), eclaircies: soleil(42, 22, 9) + N(nuage, 6), couvert: N(sombre, -3) + `<g transform="translate(-5 9)">${N(nuage)}</g>`,
        averses: soleil(44, 17, 8) + N(nuage, -2) + gouttes([26, 40]), pluie: N(nuage, -4) + gouttes([22, 33, 44]), forte_pluie: N(sombre, -4) + gouttes([18, 27, 36, 45], 13),
        orage: N(sombre, -4) + `<path fill="${jaune}" d="M34 38l-10 13h7l-3 11 12-15h-7l3-9z"/>`, brouillard: N(nuage, -8) + `<g stroke="${sombre}" stroke-width="4" stroke-linecap="round"><path d="M14 44h36M20 52h28"/></g>`,
    }
    return `<g transform="translate(${x} ${y}) scale(${t / 64})">${d[ciel]}</g>`
}
const TONS: Record<Avis, { plein: string, fond: string, texte: string, signe: string }> = {
    favorable: { plein: '#12813f', fond: '#e6f4ea', texte: '#0b6630', signe: 'M7 12.500l3.500 3.500L17 9' },
    prudence: { plein: '#c97a00', fond: '#fff3dc', texte: '#8a5200', signe: 'M12 6.500v7M12 17.300v.2' },
    defavorable: { plein: '#c62f3b', fond: '#fdeaec', texte: '#a11f2b', signe: 'M8 8l8 8M16 8l-8 8' },
}
const pastille = (a: Avis, x: number, y: number, t: number) => `<g transform="translate(${x} ${y}) scale(${t / 24})"><circle cx="12" cy="12" r="12" fill="${TONS[a].plein}"/><path d="${TONS[a].signe}" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/></g>`

/** Mêmes mots que la page météo du site (Previsions.tsx). */
const LIBELLES: Record<Avis, string> = { favorable: 'Favorable', prudence: 'Prudence', defavorable: 'Défavorable' }
const attendre = { defavorable: 'Attendez' }
const MOTS: Record<string, Partial<Record<Avis, string>>> = { eau: { favorable: 'Pas nécessaire', prudence: 'À prévoir', defavorable: 'Nécessaire' }, maladies: { favorable: 'Risque faible', prudence: 'Risque élevé' }, traitement: attendre, semis: attendre, engrais: attendre, recolte: attendre, climat: { favorable: 'Convient', prudence: 'À vérifier' } }
type Dit = Omit<Conseil, 'cle'> & { cle: string }
const mot = (c: Dit) => MOTS[c.cle]?.[c.avis] || LIBELLES[c.avis]

/* -------------------------------- Dates -------------------------------- */

const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), semaine = (d: string) => SEMAINE[new Date(`${d}T00:00:00Z`).getUTCDay()]
const dateLongue = (d: string) => `${semaine(d)} ${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`
const quandDe = (jours: Jour[]) => (d: string) => (d === jours[0]?.date ? "aujourd'hui" : d === jours[1]?.date ? 'demain' : `${semaine(d)} ${Number(d.slice(8))}`)
const virgule = (n: number) => String(n).replace('.', ',')

/* ---------------------------- Parties communes ---------------------------- */

/** Bandeau vert : logo, sujet et date. `suite` dessine le reste du bandeau et rend sa hauteur. */
function entete(f: Feuille, sujet: string, date: string, suite: (y: number) => { h: number, svg: string }) {
    const s = suite(236)
    f.pose(`<rect width="${LARGEUR}" height="${s.h}" fill="${C.vert}"/><path fill="${C.sombre}" opacity=".35" d="M1080 0v${s.h}H${LARGEUR - 330}C${LARGEUR - 120} ${s.h - 90} ${LARGEUR - 60} 210 ${LARGEUR - 260} 0z"/>`)
    f.pose(image(LOGO_BLANC.src, M - 4, 44, LOGO_BLANC.l * 0.7, 140))
    f.pose(ecrit(sujet, LARGEUR - M, 98, 36, 700, C.blanc, 'droite') + ecrit(maj(dateLongue(date)), LARGEUR - M, 142, 28, 500, C.blanc, 'droite'))
    f.pose(s.svg); f.y = s.h
}
function signature(f: Feuille, { date, heure, mentions }: { date: string, heure?: number, mentions: string[] }) {
    f.y += 44
    const haut = f.y, l = LOGO_COULEURS.l * 0.64
    f.pose(`<rect x="0" y="${haut}" width="${LARGEUR}" height="8" fill="${C.feuille}"/>`)
    f.pose(image(LOGO_COULEURS.src, M, haut + 42, l, 128)); f.y = haut + 32
    const x = M + l + 44
    f.texte('Préparé par HewAgri', { x, taille: 34, g: 700, couleur: C.sombre })
    f.texte(`${maj(dateLongue(date))}${heure === undefined ? '' : `, ${heure} h`} · kivugreen.cd`, { x, taille: 27, g: 600, couleur: C.encre })
    mentions.forEach((m) => f.texte(m, { x, taille: 23, couleur: C.gris, pas: 1.4 }))
    f.y = Math.max(f.y, haut + 170) + 40
}
const titre = (f: Feuille, t: string, avant = 52) => { f.y += avant; f.texte(t, { taille: 42, g: 800, couleur: C.sombre, pas: 1.2 }) }

function conseils(f: Feuille, liste: Dit[], jours: Jour[], detail: (c: Dit) => boolean) {
    const quand = quandDe(jours), x = M + 78
    liste.forEach((c, i) => {
        if (i) f.trait(24, 24, x); else f.y += 24
        f.pose(pastille(c.avis, M, f.y + 2, 52))
        const m = mot(c), droite = mesure(m, 28, 700)
        const y = f.y; f.texte(c.titre, { x, taille: 34, g: 700, max: LARGEUR - M - x - droite - 24 })
        f.pose(ecrit(m, LARGEUR - M, y + 35, 28, 700, TONS[c.avis].texte, 'droite'))
        f.y += 2; f.texte(c.resume, { x, taille: 30, pas: 1.36 })
        if (c.creneaux?.length) {
            f.y += 14; let cx = x
            for (const k of c.creneaux.slice(0, 3)) {
                const t = `${maj(quand(k.date))}, ${k.de} h à ${k.a} h`, l = mesure(t, 27, 700) + 40
                if (cx + l > LARGEUR - M) { cx = x; f.y += 64 }
                f.pose(`<rect x="${cx}" y="${f.y}" width="${l}" height="52" rx="14" fill="${TONS.favorable.fond}"/>` + ecrit(t, cx + 20, f.y + 36, 27, 700, TONS.favorable.texte)); cx += l + 14
            }
            f.y += 56
        }
        if (c.detail && detail(c)) { f.y += 6; f.texte(c.detail, { x, taille: 27, couleur: C.gris, pas: 1.4 }) }
    })
}

/** Année agricole de septembre à août : saisons, date du jour et périodes de semis de la culture. */
function calendrier(f: Feuille, saison: Saison, date: string, semis?: { nom: string, mode: string, fenetres: { de: string, a: string }[] }) {
    const l = UTILE / 12, rang = (mj: string) => ((Number(mj.slice(0, 2)) + 3) % 12) + (Number(mj.slice(3)) - 1) / 31
    const jour = M + rang(date.slice(5)) * l + 4
    f.y += 56
    const y = f.y + 40
    f.pose(ecrit("Aujourd'hui", Math.min(Math.max(jour, M + 90), LARGEUR - M - 90), f.y + 18, 26, 700, C.encre, 'centre'))
    for (const [code, de, n] of [['A', 0, 5], ['B', 5, 5], ['C', 10, 2]] as [string, number, number][]) {
        const ici = code === saison.code, x = M + de * l
        f.pose(`<rect x="${x + 2}" y="${y}" width="${n * l - 4}" height="66" rx="12" fill="${ici ? C.vert : C.fond}"/>` + ecrit(`Saison ${code}`, x + (n * l) / 2, y + 44, n > 2 ? 30 : 26, 700, ici ? C.blanc : C.gris, 'centre'))
    }
    'SONDJFMAMJJA'.split('').forEach((m, i) => f.pose(ecrit(m, M + (i + 0.5) * l, y + 104, 27, 600, C.gris, 'centre')))
    f.y = y + 116
    if (semis?.fenetres.length) {
        // Une période à cheval sur la fin août et septembre se dessine en deux morceaux.
        const morceaux = semis.fenetres.flatMap((w) => { const a = rang(w.de), b = rang(w.a); return b < a ? [[a, 12], [0, b]] : [[a, b]] })
        for (const [a, b] of morceaux) { f.pose(`<rect x="${M + a * l}" y="${f.y + 8}" width="${Math.max((b - a) * l, 26)}" height="18" rx="9" fill="${C.orange}"/>`) }
        f.y += 44
        f.pose(`<rect x="${M}" y="${f.y + 6}" width="34" height="18" rx="9" fill="${C.orange}"/>`)
        f.texte(`${semis.mode} ${semis.nom} : période conseillée au Nord-Kivu`, { x: M + 48, taille: 26, g: 600, couleur: C.gris })
    }
    f.pose(`<path d="M${jour} ${y - 14}v92" stroke="${C.encre}" stroke-width="5" stroke-linecap="round"/>`)
}

/* -------------------------------- Cartes -------------------------------- */

interface Lieu { nom: string, detail: string }
interface Bulletin { date: string, altitude: number | null, heures: Heure[], jours: Jour[], alertes: Alerte[], conseils: Conseil[], messages?: { titre: string, message: string }[] }
const situation = (l: Lieu, altitude: number | null) => [l.detail, altitude ? `${Math.round(altitude)} m` : ''].filter(Boolean).join(' · ')
const MENTION_METEO = 'Prévisions : MET Norway, licence CC BY 4.0'
const utiles = <T extends Dit>(l: T[]) => l.filter((c) => c.avis !== 'favorable' || !['eau', 'maladies'].includes(c.cle))

export function carteMeteo({ lieu, b, saison, seul }: { lieu: Lieu, b: Bulletin, saison: Saison, seul?: boolean }): Carte {
    const f = new Feuille(), h = b.heures[0], quand = quandDe(b.jours)
    entete(f, 'Météo agricole', b.date, (y) => {
        const t = ajuste(lieu.nom, 800, UTILE, 88, 44)
        let svg = ecrit(lignes(lieu.nom, t, 800, UTILE, 1)[0], M, y + 78, t, 800, C.blanc) + ecrit(lignes(situation(lieu, b.altitude), 30, 500, UTILE, 1)[0], M, y + 126, 30, 500, C.blanc)
        if (!h) return { h: y + 170, svg }
        const T = `${Math.round(h.temp)}°`, xT = M + 210, xF = xT + mesure(T, 150, 800) + 44
        svg += icone(h.ciel, M - 6, y + 160, 180, true) + ecrit(T, xT, y + 302, 150, 800, C.blanc)
        svg += ecrit(LIBELLE_CIEL[h.ciel], xF, y + 238, ajuste(LIBELLE_CIEL[h.ciel], 700, LARGEUR - M - xF, 42, 28), 700, C.blanc) + ecrit(`Vent ${Math.round(h.vent)} km/h · Humidité ${Math.round(h.hr)} %`, xF, y + 288, 30, 500, C.blanc)
        return { h: y + 366, svg }
    })
    // Cinq jours : le temps, les températures, puis la pluie en barres.
    const J = b.jours.slice(0, 5), l = UTILE / Math.max(J.length, 1), y = f.y + 44, max = Math.max(10, ...J.map((j) => j.pluie))
    J.forEach((j, i) => {
        const cx = M + (i + 0.5) * l, haut = j.pluie >= 0.5 ? Math.max(8, (j.pluie / max) * 96) : 0
        if (!i) f.pose(`<rect x="${M}" y="${y - 12}" width="${l}" height="424" rx="22" fill="${C.fond}"/>`)
        const d = i === 0 ? "Aujourd'hui" : i === 1 ? 'Demain' : maj(quand(j.date))
        f.pose(ecrit(d, cx, y + 30, ajuste(d, 700, l - 16, 27, 20), 700, C.encre, 'centre') + icone(j.ciel, cx - 52, y + 46, 104))
        f.pose(ecrit(`${Math.round(j.max)}°`, cx, y + 206, 46, 800, C.encre, 'centre') + ecrit(`${Math.round(j.min)}°`, cx, y + 246, 30, 500, C.gris, 'centre'))
        f.pose((haut ? `<path fill="${C.pluie}" d="M${cx - 17} ${y + 362}v${-(haut - 7)}q0 -7 7 -7h20q7 0 7 7v${haut - 7}z"/>` : '') + `<rect x="${cx - 40}" y="${y + 362}" width="80" height="2" fill="#b9cabf"/>` + ecrit(haut ? `${virgule(j.pluie)} mm` : 'Sec', cx, y + 398, 27, 700, haut ? C.encre : C.gris, 'centre'))
    })
    if (J.length) f.y = y + 424
    for (const x of [...(b.messages || []).map((m) => ({ t: m.titre, d: m.message })), ...b.alertes.map((a) => ({ t: `${a.titre}${a.dates.length ? ` (${a.dates.map(quand).join(', ')})` : ''}`, d: a.conseil }))]) {
        f.y += 28; const haut = f.y, i = f.corps.length; f.pose(''); f.y += 20
        f.pose(pastille('prudence', M + 28, f.y + 6, 48)); f.texte(x.t, { x: M + 100, max: UTILE - 130, taille: 33, g: 700, couleur: TONS.prudence.texte }); f.texte(x.d, { x: M + 100, max: UTILE - 130, taille: 28, pas: 1.36 })
        f.y += 24; f.corps[i] = `<rect x="${M}" y="${haut}" width="${UTILE}" height="${f.y - haut}" rx="22" fill="${TONS.prudence.fond}"/>`
    }
    titre(f, `${saison.nom} : ${saison.periode}`); calendrier(f, saison, b.date)
    const c = seul ? [] : utiles(b.conseils)
    if (c.length) { titre(f, 'Que faire au champ'); conseils(f, c, b.jours, () => false) }
    signature(f, { date: b.date, heure: h?.heure, mentions: [MENTION_METEO, 'À adapter à votre champ'] })
    return f.fini()
}

export type VarieteCarte = ConseilsPour['semences']['rows'][number] & { photo?: string | null, rendement?: string | null }
export function carteCulture({ c, culture, lieu, b, varietes }: { c: ConseilsPour, culture: Culture, lieu: Lieu, b: Bulletin, varietes: VarieteCarte[] }): Carte {
    const f = new Feuille(), h = b.heures[0]
    entete(f, 'Conseils de culture', b.date, (y) => {
        const t = ajuste(c.culture.nom, 800, h ? 660 : UTILE, 104, 60)
        let svg = ecrit(c.culture.nom, M, y + 88, t, 800, C.blanc) + lignes(`${lieu.nom}, ${situation(lieu, b.altitude)}`, 30, 500, h ? 660 : UTILE, 2).map((x, i) => ecrit(x, M, y + 140 + i * 40, 30, 500, C.blanc)).join('')
        if (h) svg += icone(h.ciel, LARGEUR - M - 262, y + 14, 120, true) + ecrit(`${Math.round(h.temp)}°`, LARGEUR - M, y + 106, 88, 800, C.blanc, 'droite') + ecrit(LIBELLE_CIEL[h.ciel], LARGEUR - M, y + 156, 27, 600, C.blanc, 'droite')
        return { h: y + 226, svg }
    })
    const liste = utiles(c.conseils), premier = c.culture.validee ? liste.find((x) => x.cle === 'semis') : undefined
    if (premier) {
        const ton = TONS[premier.avis]; f.y += 44
        const haut = f.y, i = f.corps.length; f.pose(''); f.y += 26
        f.pose(pastille(premier.avis, M + 32, f.y + 6, 92))
        const o = { x: M + 156, max: UTILE - 190 }
        f.texte(premier.titre, { ...o, taille: 31, g: 600, couleur: C.encre }); f.texte(mot(premier), { ...o, taille: 56, g: 800, couleur: ton.texte, pas: 1.16 }); f.y += 6
        f.texte(premier.resume, { ...o, taille: 31, g: 600, pas: 1.36 }); f.y += 6; f.texte(premier.detail, { ...o, taille: 28, pas: 1.4 }); f.y += 30
        f.corps[i] = `<rect x="${M}" y="${haut}" width="${UTILE}" height="${f.y - haut}" rx="26" fill="${ton.fond}"/>`
    }
    titre(f, `${c.saison.nom} : ${c.saison.periode}`)
    if (c.periode && c.periode.etat !== 'ouverte') f.texte(`Prochain semis dans ${c.periode.dans} jour${c.periode.dans > 1 ? 's' : ''}`, { taille: 32, g: 600, couleur: C.encre })
    calendrier(f, c.saison, b.date, culture.fiche ? { nom: c.culture.article, mode: culture.fiche.mode, fenetres: culture.fiche.fenetres } : undefined)
    titre(f, 'Que faire au champ')
    if (!c.culture.validee) { f.y += 6; f.texte(`Conseils généraux : les agronomes n'ont pas encore validé de fiche pour ${c.culture.article}.`, { taille: 28, couleur: C.gris }) }
    conseils(f, liste.filter((x) => x !== premier), b.jours, (x) => c.culture.validee && ((x.cle === 'engrais' && x.avis !== 'defavorable') || (x.cle === 'climat' && x.avis !== 'favorable') || x.cle === 'maladies'))
    titre(f, 'Semences adaptées à ce lieu')
    if (varietes.length) {
        f.y += 22
        const l = (UTILE - 28) / 2
        for (let i = 0; i < varietes.length; i += 2) {
            const haut = f.y
            varietes.slice(i, i + 2).forEach((v, k) => {
                const x = M + k * (l + 28), id = `p${i + k}`, tx = x + 164, max = l - 164
                f.pose(`<clipPath id="${id}"><rect x="${x}" y="${haut}" width="144" height="144" rx="20"/></clipPath>` + (v.photo ? image(v.photo, x, haut, 144, 144, `clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"`) : `<rect x="${x}" y="${haut}" width="144" height="144" rx="20" fill="${C.fond}"/><path transform="translate(${x + 36} ${haut + 36}) scale(3)" fill="${C.feuille}" d="M12 21C5 17 3 10 4 4c7 0 12 5 8 17zM13 19c0-7 3-10 8-10 0 6-3 9-8 10z"/>`))
                const nom = lignes(v.nom, 31, 700, max, 2); nom.forEach((t, n) => f.pose(ecrit(t, tx, haut + 32 + n * 36, 31, 700, C.encre)))
                const prix = v.en_vente && v.a_partir_de ? `Dès ${Number(v.a_partir_de.prix).toLocaleString('fr-FR')} ${v.a_partir_de.devise}` : ''
                const infos = [prix, v.cycle && `Cycle ${v.cycle}`, v.rendement].filter(Boolean).flatMap((t) => lignes(t, 25, 500, max, 2)).slice(0, 4 - nom.length)
                infos.forEach((t, n) => f.pose(ecrit(t, tx, haut + 32 + nom.length * 36 + n * 34, 25, 500, C.gris)))
            })
            f.y = haut + 144 + 26
        }
        f.y -= 6
        f.texte([varietes.some((v) => v.rendement) ? 'Rendement au champ selon le catalogue national.' : '', varietes.some((v) => v.en_vente) ? 'Prix et achat sur kivugreen.cd.' : 'Pas encore en vente sur HewAgri.'].join(' '), { taille: 26, g: 600, couleur: C.gris })
    } else f.texte(c.semences.au_catalogue === 0 ? "Le catalogue national n'a pas encore de variété pour cette culture." : c.semences.au_catalogue === null ? "Le catalogue des semences n'a pas répondu." : 'Aucune variété du catalogue national ne cite ce lieu ou cette altitude.', { taille: 30, pas: 1.4 })
    f.y += 8; f.texte(c.semences.conseil || 'Prenez une semence certifiée.', { taille: 30, pas: 1.4 })
    signature(f, { date: b.date, heure: h?.heure, mentions: [MENTION_METEO, ...(c.source ? ['Conseils : agronomes du Nord-Kivu, mars 2021'] : []), 'À adapter à votre champ'] })
    return f.fini()
}

export function carteGuide({ c, date }: { c: Pick<ConseilsPour, 'culture' | 'guide' | 'saison'>, date: string }): Carte {
    const f = new Feuille()
    entete(f, 'Guide de culture', date, (y) => {
        const t = `Cultiver ${c.culture.article}`
        return { h: y + 178, svg: ecrit(t, M, y + 78, ajuste(t, 800, UTILE, 80, 44), 800, C.blanc) + ecrit(`${c.guide.length} étapes, du terrain à la récolte`, M, y + 130, 32, 500, C.blanc) }
    })
    f.y += 44
    const x = M + 104
    c.guide.forEach((g, i) => {
        const haut = f.y, k = f.corps.length; f.pose('')
        f.pose(`<circle cx="${M + 34}" cy="${haut + 34}" r="34" fill="${C.vert}"/>` + ecrit(String(i + 1), M + 34, haut + 47, 38, 800, C.blanc, 'centre'))
        f.y += 8; f.texte(g.titre, { x, taille: 38, g: 800, couleur: C.sombre }); f.y += 4
        for (const p of g.points) { f.y += 8; f.pose(`<circle cx="${x + 7}" cy="${f.y + 25}" r="6" fill="${C.feuille}"/>`); f.texte(p, { x: x + 32, taille: 30, pas: 1.36 }) }
        f.y += 40
        if (i < c.guide.length - 1) f.corps[k] = `<rect x="${M + 32}" y="${haut + 68}" width="4" height="${f.y - haut - 68}" fill="${C.trait}"/>`
    })
    f.y -= 24
    signature(f, { date, mentions: ['Conseils validés à Goma en mars 2021 par des agronomes du Nord-Kivu.', 'Projet FARM de Mercy Corps, avec KivuGreen.', ...(c.saison.validee ? [] : ['À adapter à votre région.'])] })
    return f.fini()
}
