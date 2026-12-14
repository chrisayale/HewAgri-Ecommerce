/**
 * Calculs/validations purs (aucun accès DB) pour l'enrôlement d'un membre
 * sans compte préalable (voir controller.users.ts register()) :
 * - validation agriculteur SANS téléphone personnel (proche obligatoire).
 * - construction d'un candidat d'adresse @kivugreen.cd (l'unicité réelle,
 *   qui nécessite un accès DB, est vérifiée par l'appelant en boucle).
 * - message SMS de création de compte (identifiant + PIN).
 */

export const LIENS_PROCHE = [
    "Mon conjoint(e)", "Père", "Mère", "Ami(e)", "Frère", "Sœur",
    "Belle-mère", "Beau-père", "Mon enfant", "Cousin(e)", "Oncle", "Tante", "Autre",
] as const

export interface DecisionTelephone {
    autorise: boolean
    motif_rejet?: string
}

/**
 * a_telephone=true : le téléphone personnel (`phone`) est requis en amont
 * (déjà validé ailleurs). a_telephone=false : lien_proche (parmi
 * LIENS_PROCHE, "Autre" exigeant lien_proche_autre), nom_proche et
 * telephone_proche sont requis à la place.
 */
export function validerDeclarationTelephone({
    a_telephone,
    phone,
    lien_proche,
    lien_proche_autre,
    nom_proche,
    telephone_proche,
}: {
    a_telephone: boolean
    phone?: string | null
    lien_proche?: string | null
    lien_proche_autre?: string | null
    nom_proche?: string | null
    telephone_proche?: string | null
}): DecisionTelephone {
    if (a_telephone) {
        if (!phone) return { autorise: false, motif_rejet: "Le numéro de téléphone personnel est requis." }
        return { autorise: true }
    }
    if (!lien_proche || !(LIENS_PROCHE as readonly string[]).includes(lien_proche)) {
        return { autorise: false, motif_rejet: `lien_proche doit être l'une des valeurs suivantes : ${LIENS_PROCHE.join(', ')}.` }
    }
    if (lien_proche === 'Autre' && !lien_proche_autre) {
        return { autorise: false, motif_rejet: "Précisez lien_proche_autre quand lien_proche est 'Autre'." }
    }
    if (!nom_proche) return { autorise: false, motif_rejet: "Le nom complet du proche est requis." }
    if (!telephone_proche) return { autorise: false, motif_rejet: "Le numéro de téléphone du proche est requis." }
    return { autorise: true }
}

const retirerAccents = (texte: string) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '')

/**
 * Candidat d'adresse @kivugreen.cd - l'appelant doit vérifier l'unicité en
 * DB et régénérer avec un `tentative` supérieur en cas de collision
 * (jamais garanti unique par cette seule fonction, pure et sans accès DB).
 */
export function construireEmailKivugreenCandidat({
    prenom,
    nom,
    tentative = 0,
}: { prenom?: string | null, nom?: string | null, tentative?: number }): string {
    const nettoyer = (s: string) => retirerAccents(String(s || '').toLowerCase()).replace(/[^a-z0-9]/g, '')
    const base = [nettoyer(prenom || ''), nettoyer(nom || '')].filter(Boolean).join('.') || 'membre'
    const suffixe = tentative > 0 ? String(Math.floor(Math.random() * 10000)).padStart(4, '0') : ''
    return `${base}${suffixe}@kivugreen.cd`
}

export function construireMessageCreationCompte({
    nom,
    identifiant,
    pin,
}: { nom?: string | null, identifiant: string, pin: string }): string {
    return `Bonjour ${nom || ''}, votre compte KivuGreen-HewAgri a été créé. Identifiant de connexion: ${identifiant} - Code PIN: ${pin}. Gardez-le confidentiel.`
}
