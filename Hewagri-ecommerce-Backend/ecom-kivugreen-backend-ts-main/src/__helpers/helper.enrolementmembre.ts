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


/**
 * Enrôlement en multipart (POS, photos KYC jointes) : les booléens arrivent
 * en chaîne ("true"/"false"/"1"/"0") - à normaliser avant enregistrement.
 */
export function estVrai(v: any): boolean {
    return v === true || v === 1 || v === 'true' || v === '1'
}

/** L'agriculteur déclare-t-il NE PAS avoir de téléphone personnel ? */
export function estSansTelephone(body: any): boolean {
    const v = body?.a_telephone
    return v === false || v === 0 || v === 'false' || v === '0'
}

// Champs envoyés en JSON-stringifié dans un formulaire multipart.
export const CHAMPS_JSON_ENROLEMENT = ['idroles', 'parcelles', 'culturesPhares', 'typeAgriculture']

/** Décode en place les champs JSON d'un corps multipart (no-op en JSON). */
export function decoderChampsJSON(body: any, champs: string[] = CHAMPS_JSON_ENROLEMENT): void {
    if (!body) return
    for (const c of champs) {
        const v = body[c]
        if (typeof v === 'string' && v.trim() && /^[\[{]/.test(v.trim())) {
            try { body[c] = JSON.parse(v) } catch (e) { /* laissé tel quel : le validateur le rejettera */ }
        }
    }
}

// Photos KYC acceptées à l'enrôlement.
export const MIMES_PHOTO_KYC = ['image/jpeg', 'image/png', 'image/webp']

/** Validation d'une photo KYC jointe (facultative côté API). */
export function validerPhotoKyc(fichier: any, libelle: string): string | null {
    if (!fichier) return null
    const f = Array.isArray(fichier) ? fichier[0] : fichier
    if (f?.mimetype && !MIMES_PHOTO_KYC.includes(f.mimetype)) return `${libelle} : format accepté JPG, PNG ou WEBP.`
    return null
}
