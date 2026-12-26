/** Contrôle des réglages météo saisis dans l'administration (fonctions pures). */
import { cleLieu, Seuils, SEUILS_DEFAUT } from './helper.meteo'

/** Bornes de saisie : un seuil hors de ces valeurs rendrait les alertes muettes ou permanentes. */
export const BORNES: Record<keyof Seuils, [number, number, string]> = {
    pluie_attention: [5, 100, 'Fortes pluies'], pluie_danger: [10, 200, 'Très fortes pluies'], vent: [15, 120, 'Vent fort'],
    chaleur: [25, 45, 'Forte chaleur'], froid: [0, 15, 'Nuits froides'], traitement_vent: [5, 30, 'Vent maximum pour traiter'], traitement_temp: [20, 38, 'Température maximum pour traiter'],
}
const CLES = Object.keys(SEUILS_DEFAUT) as (keyof Seuils)[]
const objet = (v: any) => { if (typeof v !== 'string') return v; try { return JSON.parse(v) } catch { return null } }
const valide = (cle: keyof Seuils, v: any) => typeof v === 'number' && Number.isFinite(v) && v >= BORNES[cle][0] && v <= BORNES[cle][1]

/** Seuils lus en base : toute valeur absente ou hors bornes reprend sa valeur d'origine. */
export function lireSeuils(brut: any): Seuils {
    const o = objet(brut) || {}, s = { ...SEUILS_DEFAUT }
    for (const cle of CLES) if (valide(cle, o[cle])) s[cle] = o[cle]
    return s.pluie_danger > s.pluie_attention ? s : { ...s, pluie_attention: SEUILS_DEFAUT.pluie_attention, pluie_danger: SEUILS_DEFAUT.pluie_danger }
}
export function validerSeuils(brut: any): { erreur: string } | { seuils: Seuils } {
    const s = { ...SEUILS_DEFAUT }
    for (const cle of CLES) {
        const v = brut?.[cle] === null || brut?.[cle] === '' ? NaN : Number(brut?.[cle]), [min, max, libelle] = BORNES[cle]
        if (!valide(cle, v)) return { erreur: `${libelle} : choisissez une valeur entre ${min} et ${max}.` }
        s[cle] = v
    }
    if (s.pluie_danger <= s.pluie_attention) return { erreur: 'Le seuil des très fortes pluies doit dépasser celui des fortes pluies.' }
    return { seuils: s }
}

export const NIVEAUX = ['info', 'attention', 'danger']
const DUREE_MAX = 90 * 24 * 3600 * 1000
const texte = (v: any) => (typeof v === 'string' ? v.replace(/\r/g, '').trim() : '')
export function validerMessage(b: any, provinces: string[]): { erreur: string } | { champs: Record<string, any> } {
    const titre = texte(b?.titre).replace(/\s+/g, ' '), message = texte(b?.message), debut = new Date(b?.debut), fin = new Date(b?.fin)
    if (titre.length < 3 || titre.length > 120) return { erreur: 'Le titre doit avoir entre 3 et 120 caractères.' }
    if (message.length < 5 || message.length > 600) return { erreur: 'Le message doit avoir entre 5 et 600 caractères.' }
    if (!NIVEAUX.includes(b?.niveau)) return { erreur: "Choisissez l'importance du message." }
    if (!Array.isArray(b?.provinces) || b.provinces.some((p: any) => !provinces.includes(p))) return { erreur: 'Une province choisie est inconnue.' }
    if (isNaN(debut.getTime()) || isNaN(fin.getTime())) return { erreur: 'Indiquez le début et la fin.' }
    if (fin <= debut) return { erreur: 'La fin doit être après le début.' }
    if (fin.getTime() - debut.getTime() > DUREE_MAX) return { erreur: 'Un message dure 90 jours au plus.' }
    return { champs: { titre, message, niveau: b.niveau, provinces: [...new Set(b.provinces)], debut, fin } }
}

export interface MessageMeteo { id: number, titre: string, message: string, niveau: string, provinces: string[], debut: Date, fin: Date, arrete: boolean }
export const messageVue = (m: any): MessageMeteo => ({ ...m, provinces: Array.isArray(objet(m.provinces)) ? objet(m.provinces) : [], arrete: Boolean(m.arrete) })
export const statutMessage = (m: MessageMeteo, maintenant = Date.now()) => (m.arrete ? 'arrete' : new Date(m.fin).getTime() <= maintenant ? 'termine' : new Date(m.debut).getTime() > maintenant ? 'programme' : 'en_ligne')
/** Messages en cours pour la province d'un lieu, les plus graves d'abord. Sans province connue : messages nationaux seulement. */
export const messagesPour = (messages: MessageMeteo[], province: string | null, maintenant = Date.now()) => messages
    .filter((m) => statutMessage(m, maintenant) === 'en_ligne' && (!m.provinces.length || (province !== null && m.provinces.some((p) => cleLieu(p) === cleLieu(province)))))
    .sort((a, b) => NIVEAUX.indexOf(b.niveau) - NIVEAUX.indexOf(a.niveau) || b.id - a.id).slice(0, 3)
    .map(({ id, titre, message, niveau }) => ({ id, titre, message, niveau }))
