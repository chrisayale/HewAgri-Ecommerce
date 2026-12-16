/**
 * Règles pures (aucun accès DB) du passage en caisse e-commerce, partagées
 * par Services.placecommande (commande réelle) et Services.devisCommande
 * (devis en lecture seule affiché au client AVANT paiement) : le montant
 * affiché et le montant débité sortent ainsi du même calcul.
 */

/** Montant minimum accepté pour un paiement en USD (voir placecommande). */
export const MINIMUM_PAIEMENT_USD = 1

/** Méthode de livraison qui livre à une adresse saisie par le client (historique : id 4). */
export const TYPE_LIVRAISON_AVEC_ADRESSE = 4

/**
 * Frais de livraison facturés (CDF) = tarif de la méthode choisie
 * (Typelivraisons.frais_livraison, affiché au client) + supplément de la
 * modalité finale (Configs.prix_livraison_entrepot/proximite/domicile).
 * Auparavant seul le supplément de modalité était facturé : le client voyait
 * les frais de la méthode à l'écran sans qu'ils soient jamais débités.
 */
export function calculerFraisLivraisonCdf({ frais_methode, frais_modalite }: { frais_methode?: number | string | null, frais_modalite?: number | string | null }): number {
    const m = Number(frais_methode)
    const s = Number(frais_modalite)
    return (Number.isFinite(m) && m > 0 ? m : 0) + (Number.isFinite(s) && s > 0 ? s : 0)
}

/** Une adresse est obligatoire pour une livraison à domicile ou la méthode "à adresse". */
export function adresseLivraisonRequise({ mode_livraison, type_livraison }: { mode_livraison?: string, type_livraison?: number | string }): boolean {
    return mode_livraison === 'domicile' || parseInt(String(type_livraison)) === TYPE_LIVRAISON_AVEC_ADRESSE
}

/** Lieux desservis d'une méthode de livraison, quel que soit le format stocké (liste, JSON, texte). */
export function lieuxLivraison(v: unknown): string[] {
    let l: unknown = v
    if (typeof v === 'string') {
        try { l = JSON.parse(v) } catch { l = v }
    }
    const liste = Array.isArray(l) ? l : typeof l === 'string' ? l.split(',') : []
    return Array.from(new Set(liste.map((x) => String(x ?? '').trim()).filter(Boolean)))
}

export type OperateurMobileMoney = 'vodacom' | 'airtel' | 'orange' | 'africell'

const PREFIXES: Record<string, OperateurMobileMoney> = {
    '81': 'vodacom', '82': 'vodacom', '83': 'vodacom',
    '97': 'airtel', '98': 'airtel', '99': 'airtel',
    '80': 'orange', '84': 'orange', '85': 'orange', '89': 'orange',
    '90': 'africell', '91': 'africell',
}

export interface ResultatTelephone {
    valide: boolean
    /** Format national 0XXXXXXXXX quand valide. */
    normalise?: string
    operateur?: OperateurMobileMoney
    motif?: string
}

/**
 * Numéro mobile money RDC : 0XXXXXXXXX, 243XXXXXXXXX ou +243XXXXXXXXX
 * (9 chiffres après l'indicatif), préfixe opérateur reconnu.
 */
export function analyserTelephoneMobileMoney(brut: string | null | undefined): ResultatTelephone {
    const chiffres = String(brut ?? '').replace(/[\s\-().]/g, '').replace(/^\+/, '')
    if (!chiffres) return { valide: false, motif: 'Numéro de téléphone manquant.' }
    if (!/^\d+$/.test(chiffres)) return { valide: false, motif: 'Le numéro ne doit contenir que des chiffres.' }
    let local: string
    if (chiffres.startsWith('243') && chiffres.length === 12) local = chiffres.slice(3)
    else if (chiffres.startsWith('0') && chiffres.length === 10) local = chiffres.slice(1)
    else if (chiffres.length === 9) local = chiffres
    else return { valide: false, motif: 'Format attendu : 0XXXXXXXXX ou +243XXXXXXXXX (9 chiffres après l\'indicatif).' }
    const operateur = PREFIXES[local.slice(0, 2)]
    if (!operateur) return { valide: false, motif: `Préfixe 0${local.slice(0, 2)} non reconnu (Vodacom, Airtel, Orange ou Africell).` }
    return { valide: true, normalise: `0${local}`, operateur }
}
