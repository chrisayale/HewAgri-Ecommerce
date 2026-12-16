/**
 * Emballages de vente en gros : validation du catalogue et conditionnement
 * d'un produit (unité de vente + poids net en kg), voir model.emballages.ts.
 */

export const TYPES_EMBALLAGE: Record<string, string> = {
    sac: 'Sac',
    caisse: 'Caisse',
    cagette: 'Cagette',
    carton: 'Carton',
    bidon: 'Bidon',
    panier: 'Panier',
    filet: 'Filet',
    regime: 'Régime',
    botte: 'Botte',
    autre: 'Autre',
}

const nombreOuNull = (v: any): number | null | 'invalide' => {
    if (v === null || v === undefined || v === '' || v === 'null') return null
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : 'invalide'
}

/** Valide un emballage saisi dans l'admin (multipart : tout arrive en chaîne). */
export function normaliserEmballage(body: any): { emballage?: any, erreur?: string } {
    const type = String(body?.type ?? 'sac').trim().toLowerCase()
    if (!TYPES_EMBALLAGE[type]) return { erreur: `Type d'emballage inconnu : ${type}.` }
    const repere = String(body?.repere ?? '').trim() || null
    const nom = String(body?.nom ?? '').trim() || (repere ? `${TYPES_EMBALLAGE[type]} ${repere.toLowerCase()}` : '')
    if (!nom) return { erreur: "Le nom de l'emballage est obligatoire (ex. « Sac bande rouge »)." }
    const capacite = nombreOuNull(body?.capacite_kg)
    if (capacite === null || capacite === 'invalide') return { erreur: "La capacité en kg est obligatoire et doit être supérieure à 0." }
    const e: any = {
        nom, type, repere, capacite_kg: capacite,
        couleur: null,
        materiau: String(body?.materiau ?? '').trim() || null,
        description: String(body?.description ?? '').trim() || null,
        actif: body?.actif === undefined ? true : !(body.actif === false || body.actif === 'false' || body.actif === '0'),
        ordre: Number.isFinite(Number(body?.ordre)) ? Number(body.ordre) : 0,
    }
    const couleur = String(body?.couleur ?? '').trim()
    if (couleur) {
        if (!/^#[0-9a-fA-F]{6}$/.test(couleur)) return { erreur: "La couleur du repère doit être au format #RRGGBB." }
        e.couleur = couleur.toLowerCase()
    }
    for (const d of ['longueur_cm', 'largeur_cm', 'hauteur_cm']) {
        const v = nombreOuNull(body?.[d])
        if (v === 'invalide') return { erreur: `Dimension invalide (${d}) : nombre positif ou vide.` }
        e[d] = v
    }
    return { emballage: e }
}

/** "60 × 110 cm" / "40 × 30 × 25 cm" / null */
export function dimensionsEmballage(e: { longueur_cm?: any, largeur_cm?: any, hauteur_cm?: any } | null | undefined): string | null {
    if (!e) return null
    const d = [e.longueur_cm, e.largeur_cm, e.hauteur_cm].map(Number).filter((n) => Number.isFinite(n) && n > 0)
    return d.length ? `${d.map((n) => String(n).replace('.', ',')).join(' × ')} cm` : null
}

/**
 * Conditionnement de vente d'un produit : par emballage s'il en a un
 * (unite = nom de l'emballage, poids net = equivalence_kg du produit ou à
 * défaut la capacité nominale), sinon l'unité de mesure de base.
 */
export function conditionnementProduit(produit: any, emballage: any | null, uniteBase?: any) {
    const eqProduit = Number(produit?.equivalence_kg)
    if (emballage) {
        const poids = eqProduit > 0 && !(eqProduit === 1 && Number(emballage.capacite_kg) !== 1) ? eqProduit : Number(emballage.capacite_kg) || 1
        return {
            par_emballage: true,
            unite: emballage.nom as string,
            poids_kg: poids,
            emballage: {
                id: emballage.id, nom: emballage.nom, type: emballage.type, type_libelle: TYPES_EMBALLAGE[emballage.type] || emballage.type,
                repere: emballage.repere ?? null, couleur: emballage.couleur ?? null,
                longueur_cm: emballage.longueur_cm ?? null, largeur_cm: emballage.largeur_cm ?? null, hauteur_cm: emballage.hauteur_cm ?? null,
                dimensions: dimensionsEmballage(emballage), capacite_kg: Number(emballage.capacite_kg) || null,
                materiau: emballage.materiau ?? null, description: emballage.description ?? null, image: emballage.image ?? null,
            },
        }
    }
    const unite = uniteBase?.unity || produit?.unite_mesure || 'kg'
    return { par_emballage: false, unite, poids_kg: eqProduit > 0 ? eqProduit : Number(uniteBase?.equival_kgs) || 1, emballage: null }
}
