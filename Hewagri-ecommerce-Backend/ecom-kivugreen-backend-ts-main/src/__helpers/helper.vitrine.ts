/**
 * Partenaires affichés sur l'e-commerce (controller.vitrine.ts). Règles pures.
 * Un partenaire est visible si l'administration l'a mis en ligne ET si sa fiche
 * d'origine (banque ou autre partenaire) est active ET s'il a un logo.
 */
export const GENRES_VITRINE = ['banque', 'partenaire'] as const
export type GenreVitrine = (typeof GENRES_VITRINE)[number]
export const MAX_LOGO = 5 * 1024 * 1024

export interface Source { id: number, nom: string, type: string, statut: string, description: string | null }
type Resultat = { erreur: string, champs?: undefined } | { erreur?: undefined, champs: Record<string, any> }

const ligne = (v: any, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\s+/g, ' ').trim().slice(0, max)
const paragraphe = (v: any, max: number) => (typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)

/** Adresse http(s) seulement ; « https:// » est ajouté s'il manque. null si elle n'est pas valide. */
export function normaliserSite(v: any): string | null {
    const s = ligne(v, 300)
    try {
        const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`)
        const valide = ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && /^[a-z\d-]+(\.[a-z\d-]+)*\.[a-z][a-z\d-]+$/i.test(u.hostname)
        return valide && u.href.length <= 300 ? u.href : null
    } catch { return null }
}

export function normaliserVitrine(b: any): Resultat {
    const nom = ligne(b?.nom_affiche, 120), site = ligne(b?.site_web, 300), email = ligne(b?.email_public, 160).toLowerCase()
    const phone = ligne(b?.phone_public, 30).replace(/[^\d+]/g, ''), position = ligne(b?.position, 6)
    if (nom.length < 2) return { erreur: 'Indiquez le nom à afficher.' }
    const site_web = site ? normaliserSite(site) : null
    if (site && !site_web) return { erreur: "L'adresse du site web n'est pas valide." }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erreur: "L'adresse email n'est pas valide." }
    if (phone && !/^\+?\d{9,15}$/.test(phone)) return { erreur: "Le numéro de téléphone n'est pas valide." }
    if (position && !/^\d{1,3}$/.test(position)) return { erreur: 'La position est un nombre de 0 à 999.' }
    return { champs: { nom_affiche: nom, presentation: paragraphe(b?.presentation, 600) || null, site_web, phone_public: phone || null, email_public: email || null, adresse: ligne(b?.adresse, 200) || null, position: position ? Number(position) : null } }
}

/** Raison pour laquelle un partenaire ne peut pas être montré, ou null. */
export function raisonNonAffichable(source: Pick<Source, 'statut'> | null | undefined, vitrine: any): string | null {
    if (!source) return "Ce partenaire n'existe plus."
    if (source.statut !== 'active') return "Ce partenaire n'est pas actif : validez-le ou réactivez-le d'abord."
    if (!vitrine?.logo) return "Ajoutez d'abord le logo."
    return null
}

/** Vue publique : aucun champ de la fiche interne, sauf le type et le nom de repli. */
export const vuePublique = (genre: GenreVitrine, s: Source, v: any) => ({
    cle: `${genre}-${s.id}`, genre, type: s.type, nom: v.nom_affiche || s.nom, logo: v.logo, presentation: v.presentation ?? null,
    site_web: v.site_web ?? null, phone: v.phone_public ?? null, email: v.email_public ?? null, adresse: v.adresse ?? null,
})

/** Position choisie d'abord (les vides à la fin), puis ordre alphabétique. */
export const trier = <T extends { position: number | null, nom: string }>(liste: T[]): T[] =>
    [...liste].sort((a, b) => (a.position ?? 1000) - (b.position ?? 1000) || a.nom.localeCompare(b.nom, 'fr'))
