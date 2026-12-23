/**
 * Calculs purs (aucun accès DB) pour les messages groupés envoyés depuis
 * l'administration (controller.diffusions.ts) : à une ou plusieurs
 * coopératives, agriculteurs, clients, transporteurs, banques, partenaires,
 * membres de l'équipe ou autres utilisateurs, par WhatsApp ou SMS.
 */
import { estCanal, type Canal } from './helper.canauxmessagerie'

export const CATEGORIES_DIFFUSION = {
    cooperatives: 'Coopératives',
    agriculteurs: 'Agriculteurs',
    clients: 'Clients',
    transporteurs: 'Transporteurs',
    banques: 'Banques',
    partenaires: 'Partenaires',
    equipe: 'Équipe HewAgri',
    autres: 'Autres utilisateurs',
    manuel: 'Numéro saisi',
} as const
export type CategorieDiffusion = keyof typeof CATEGORIES_DIFFUSION

export const MESSAGE_MAX = 1000
export const DESTINATAIRES_MAX = 500

export type Destinataire = { nom?: string, phone: string, categorie?: string }

/**
 * Forme locale 0XXXXXXXXX (celle qu'attendent WhatsAppService et Keccel),
 * ou null si ce n'est pas un numéro congolais exploitable.
 */
export function normaliserTelephone(brut: unknown): string | null {
    let t = String(brut ?? '').replace(/[\s().\-\/]/g, '')
    if (!t) return null
    if (t.startsWith('+')) t = t.slice(1)
    if (t.startsWith('00')) t = t.slice(2)
    if (t.startsWith('243')) t = t.slice(3)
    if (t.startsWith('0')) t = t.slice(1)
    if (!/^[1-9]\d{8}$/.test(t)) return null
    return `0${t}`
}

/** Nettoie, retire les numéros invalides et les doublons (le premier gagne). */
export function preparerDestinataires(liste: unknown): { valides: Destinataire[], invalides: number, doublons: number } {
    const valides: Destinataire[] = []
    const vus = new Set<string>()
    let invalides = 0
    let doublons = 0
    for (const d of Array.isArray(liste) ? liste : []) {
        const phone = normaliserTelephone((d as any)?.phone)
        if (!phone) { invalides++; continue }
        if (vus.has(phone)) { doublons++; continue }
        vus.add(phone)
        const nom = String((d as any)?.nom ?? '').trim().slice(0, 120)
        const categorie = String((d as any)?.categorie ?? '').trim().slice(0, 30)
        valides.push({ phone, ...(nom ? { nom } : {}), ...(categorie ? { categorie } : {}) })
    }
    return { valides, invalides, doublons }
}

/** {nom} est remplacé par le nom du destinataire (ou retiré proprement s'il n'en a pas). */
export function personnaliser(message: string, d: Destinataire): string {
    const nom = (d.nom || '').trim()
    return message
        .replace(/[ \t]*\{nom\}/gi, (m) => (nom ? m.replace(/\{nom\}/i, nom) : ''))
        .replace(/[ \t]+([,.!?])/g, '$1')
        .trim()
}

export function validerDiffusion({ message, canal, destinataires }: { message: unknown, canal: unknown, destinataires: Destinataire[] }): string | null {
    const texte = String(message ?? '').trim()
    if (!texte) return 'Le message est vide.'
    if (texte.length > MESSAGE_MAX) return `Le message dépasse ${MESSAGE_MAX} caractères.`
    if (!estCanal(canal)) return 'Choisissez WhatsApp, SMS ou les deux.'
    if (!destinataires.length) return 'Aucun destinataire avec un numéro valide.'
    if (destinataires.length > DESTINATAIRES_MAX) return `Au plus ${DESTINATAIRES_MAX} destinataires par envoi.`
    return null
}

/** Nombre de SMS facturés (160 caractères, 153 par segment au-delà ; 70/67 avec accents hors GSM). */
export function segmentsSms(message: string): number {
    const texte = message || ''
    if (!texte) return 0
    const gsm = /^[\n\r -~£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉÄÖÑÜ§¿äöñüà€^{}\[\]~|\\]*$/.test(texte)
    const [simple, multiple] = gsm ? [160, 153] : [70, 67]
    return texte.length <= simple ? 1 : Math.ceil(texte.length / multiple)
}

export type CanalDiffusion = Canal
