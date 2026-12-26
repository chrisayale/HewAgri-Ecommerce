/**
 * Texte lu à voix haute dans le vocal météo de WhatsApp (service.voix.ts).
 * Mêmes données que la carte, en phrases courtes, sans symbole ni abréviation.
 */
import type { Alerte, Avis, Ciel, Jour } from './helper.meteo'

const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const CIEL: Record<Ciel, string> = {
    orage: 'des orages', forte_pluie: 'de fortes pluies', pluie: 'de la pluie', averses: 'de petites pluies', brouillard: 'du brouillard', couvert: 'un ciel nuageux', eclaircies: 'du soleil et des nuages', soleil: 'du soleil',
}
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const jourDit = (date: string) => SEMAINE[utc(date).getUTCDay()]
const quand = (jours: Jour[], date: string) => { const i = jours.findIndex((j) => j.date === date); return i === 0 ? "aujourd'hui" : i === 1 ? 'demain' : jourDit(date) }
const enListe = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0] || '')
const heure = (h: number) => (h === 0 ? 'minuit' : h === 12 ? 'midi' : `${h} heure${h > 1 ? 's' : ''}`)
const maj = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t)

const MOTS_FRANCAIS = /^(camp|cité|cite|mission|ville|centre|quartier|ferme|nord|sud|est|ouest|de|du|des|la|le|les|pont|route|près|pres|saint|sainte|david|haut|bas|kivu|port|vers)$/i
const ROMAINS: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6' }
/** La voix lit en français : « Masisi » deviendrait « Mazizi », « Rutshuru » garderait des u français. */
export function nomDit(nom: string): string {
    return nom.replace(/[\p{L}\p{M}]+/gu, (mot) => {
        if (ROMAINS[mot]) return ROMAINS[mot]
        const petit = mot.toLowerCase()
        if (petit === 'kivu') return 'Kivou'
        if (MOTS_FRANCAIS.test(mot) || /[à-ÿœ]/i.test(mot)) return mot
        const dit = petit.replace(/tsh|tch|ch/g, '§').replace(/sh/g, 'ch').replace(/§/g, 'tch').replace(/([aeiou])s(?=[aeiouy])/g, '$1ss').replace(/ou|u/g, 'ou').replace(/g(?=[ei])/g, 'gu').replace(/e/g, 'é').replace(/dj|j/g, 'dj')
        return maj(dit)
    }).replace(/[-/]+/g, ' ')
}
/** Unités et signes écrits en toutes lettres. */
export function aLireHaut(texte: string): string {
    return texte.replace(/[*_•]/g, '').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
        .replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1')
        .replace(/km\/h/g, 'kilomètres par heure').replace(/kg\/ha/g, "kilos à l'hectare").replace(/(\d)\s*mm\b/g, '$1 millimètres').replace(/(\d)\s*cm\b/g, '$1 centimètres').replace(/(\d)\s*°\s*C?/g, '$1 degrés')
        .replace(/(\d)\s*%/g, '$1 pour cent').replace(/\bm²/g, 'mètre carré').replace(/(\d)\s*kg\b/g, '$1 kilos').replace(/(\d)\s*ha\b/g, '$1 hectares').replace(/(\d)\s*m\b/g, '$1 mètres').replace(/(\d)\s*h\b/g, '$1 heures').replace(/(\d)\.(\d)/g, '$1,$2')
        .replace(/averses/g, 'petites pluies').replace(/HewAgri/gi, 'Hiou Agri').replace(/https?:\/\/\S+/g, '')
        .replace(/\s*:\s*/g, ' : ').replace(/\s+/g, ' ').trim()
}
const phrase = (t: string) => { const p = aLireHaut(t); return !p || /[.!?]$/.test(p) ? p : `${p}.` }

interface ConseilLu { cle: string, titre: string, avis: Avis, resume: string, detail?: string, creneaux?: { date: string, de: number, a: number }[] }
const creneauxDits = (c: ConseilLu, jours: Jour[]) => enListe((c.creneaux || []).slice(0, 2).map((x) => `${quand(jours, x.date)} de ${heure(x.de)} à ${heure(x.a)}`))
/** Conseils généraux : une phrase d'action par conseil, rien quand il n'y a rien à faire. */
const ACTIONS: Record<string, (c: ConseilLu, jours: Jour[]) => string> = {
    traitement: (c, jours) => (c.creneaux?.length ? `Vous pouvez traiter vos cultures ${creneauxDits(c, jours)}` : 'Ne traitez pas vos cultures dans les deux jours qui viennent'),
    semis: (c) => ({ favorable: 'Le sol devrait être assez humide pour semer', prudence: 'Semez seulement si le sol est déjà bien humide', defavorable: 'Attendez avant de semer, car de très fortes pluies arrivent' })[c.avis],
    eau: (c) => (c.avis === 'favorable' ? '' : 'Arrosez les légumes et les jeunes plants, tôt le matin ou le soir'),
    sechage: (c) => ({ favorable: 'Bon moment pour sécher la récolte', prudence: 'Pour sécher la récolte, gardez une bâche prête', defavorable: 'Ne séchez pas la récolte dehors sans abri, car de la pluie est prévue chaque jour' })[c.avis],
    maladies: (c) => (c.avis === 'favorable' ? '' : 'Surveillez la maladie du mildiou sur la pomme de terre et la tomate'),
}
const MAX_LETTRES = 1000

function tempsDit(jours: Jour[]): string[] {
    const [a, b, ...reste] = jours.slice(0, 5)
    if (!a) return []
    const groupes: { ciel: Ciel, noms: string[] }[] = []
    for (const j of reste) { const g = groupes[groupes.length - 1]; if (g && g.ciel === j.ciel) g.noms.push(jourDit(j.date)); else groupes.push({ ciel: j.ciel, noms: [jourDit(j.date)] }) }
    return [`Aujourd'hui, ${CIEL[a.ciel]}, avec ${a.max} degrés au maximum`, b ? `Demain, ${CIEL[b.ciel]}, et ${b.max} degrés` : '', groupes.length ? maj(groupes.map((g) => `${enListe(g.noms)}, ${CIEL[g.ciel]}`).join('. ').replace(/\. (\p{L})/gu, (_m, l) => `. ${l.toUpperCase()}`)) : '']
}

export interface LieuLu { id: string, nom: string, detail?: string }
const lieuDit = (l: LieuLu) => (/^gps-/.test(l.id) ? (l.detail ? `votre position, ${l.detail.split(',')[0].replace(/^Près de (.+)$/, (_m, n) => `près de ${nomDit(n)}`)}` : 'votre position') : nomDit(l.nom))

/** Vocal d'une réponse : la météo, la culture, ou les deux à la suite. */
export function texteAudio({ lieu, bulletin, culture }: { lieu: LieuLu, bulletin: { date: string, jours: Jour[], alertes: Alerte[], conseils: ConseilLu[], messages?: { titre: string, message: string }[] }, culture?: { avecMeteo: boolean, nom: string, article: string, conseils: ConseilLu[], semences: number, guide: boolean } }): string {
    const { jours } = bulletin, d = utc(bulletin.date), meteo = !culture || culture.avecMeteo
    const urgent = [
        ...(bulletin.messages || []).map((x) => `Message important. ${phrase(x.titre)} ${x.message}`),
        ...bulletin.alertes.map((a) => `Attention. ${phrase(`${a.titre}${a.dates.length ? `, ${enListe(a.dates.map((x) => quand(jours, x)))}` : ''}`)} ${a.conseil}`),
    ]
    const p = meteo ? [
        `Bonjour. Voici la météo agricole de ${lieuDit(lieu)}, pour ce ${jourDit(bulletin.date)} ${d.getUTCDate() === 1 ? 'premier' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`,
        ...urgent, ...tempsDit(jours),
    ] : []
    if (!culture) { const utiles = bulletin.conseils.map((c) => ACTIONS[c.cle]?.(c, jours) || '').filter(Boolean); if (utiles.length) p.push(`Au champ. ${utiles.map(phrase).join(' ')}`) } else {
        p.push(`${meteo ? 'Maintenant, voici' : 'Voici'} les conseils pour ${culture.article}${meteo ? '' : `, à ${lieuDit(lieu).replace(/^votre position/, 'votre position')}`}`)
        // Le verdict de couleur de la carte ne se voit pas : il se dit. Le mildiou des autres cultures n'a rien à faire ici.
        for (const c of culture.conseils) if (c.cle === 'eau') p.push(ACTIONS.eau(c, jours)); else if (!/pomme de terre et de la tomate/.test(c.resume)) p.push(`${c.titre}. ${c.avis === 'defavorable' && !['semis', 'climat'].includes(c.cle) ? 'Déconseillé pour le moment. ' : ''}${phrase(c.resume)}${c.creneaux?.length ? ` ${phrase(maj(creneauxDits(c, jours)))}` : ''}`)
        if (culture.semences) p.push(culture.semences > 1 ? "Les semences adaptées sont écrites sur l'image" : "La semence adaptée est écrite sur l'image")
    }
    // Trop long, personne n'écoute : on coupe entre deux phrases, jamais au milieu.
    let texte = ''
    for (const x of p.map(phrase).filter(Boolean)) { if (texte.length + x.length > MAX_LETTRES) break; texte += `${x}\n` }
    return `${texte}${phrase('Bon travail, avec HewAgri')}`
}
