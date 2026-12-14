/**
 * Statut formel/informel, forme juridique (droit congolais/OHADA) et
 * indice de formalisation d'une coopérative - fonctions pures (aucun accès
 * DB), partagées par controller.cooperatives.ts (add()/demande()/update()/
 * getonebyid()/dashboard()) et donc par les 3 surfaces (POS, Admin,
 * E-commerce) qui consomment ces mêmes endpoints.
 */

export type FormeJuridique = 'societe' | 'gie' | 'asbl_ong'

// Documents MINIMUM obligatoires par forme juridique - droit congolais/
// OHADA (AUSCGIE pour société/GIE, cadre associatif pour ASBL/ONG).
// D'autres documents peuvent être ajoutés progressivement (type 'additionnel').
export const CATEGORIES_DOCUMENTS: Record<FormeJuridique, { libelle: string, obligatoires: string[] }> = {
    societe: { libelle: 'Société (SARL/SA - AUSCGIE OHADA)', obligatoires: ['statuts', 'rccm', 'id_nat', 'attestation_fiscale'] },
    gie: { libelle: "Groupement d'Intérêt Économique (GIE - OHADA)", obligatoires: ['statuts', 'attestation_enregistrement', 'id_nat'] },
    asbl_ong: { libelle: 'ASBL / ONG', obligatoires: ['statuts', 'arrete_ministeriel', 'id_nat'] },
}

export const LIBELLES_CATEGORIES_DOCUMENTS: Record<string, string> = {
    statuts: 'Statuts notariés',
    rccm: 'Registre de Commerce et du Crédit Mobilier (RCCM)',
    id_nat: "Numéro d'identification nationale (Id. Nat.)",
    attestation_fiscale: 'Attestation fiscale',
    attestation_enregistrement: "Attestation d'enregistrement (GIE)",
    arrete_ministeriel: "Arrêté ministériel (personnalité juridique ASBL/ONG)",
}

export type TypeDocument = 'obligatoire' | 'additionnel' | 'import_export' | 'bancaire'

export interface DocumentCooperative {
    categorie: string
    type?: TypeDocument
    libelle?: string
    fichier: string
    date_ajout?: string
}

export interface DetailDocumentObligatoire {
    categorie: string
    libelle: string
    satisfait: boolean
}

export interface IndiceFormalisation {
    score_statut: number
    score_documents: number
    score_import_export: number
    score_rib: number
    score_total: number
    palier: string
    documents_obligatoires: DetailDocumentObligatoire[]
    nb_documents_additionnels: number
    nb_documents_import_export: number
}

function determinerPalier(score: number): string {
    if (score >= 75) return 'Formalisé'
    if (score >= 50) return 'Partiellement formalisé'
    if (score >= 25) return 'En cours de formalisation'
    return 'Informel'
}

export function calculerIndiceFormalisation({
    isformel,
    forme_juridique,
    documents,
    comptes_bancaires,
    compte_mobile_money_business,
}: {
    isformel?: boolean | number | null
    forme_juridique?: string | null
    documents?: DocumentCooperative[] | null
    comptes_bancaires?: any[] | null
    compte_mobile_money_business?: boolean | null
}): IndiceFormalisation {
    const estFormel = isformel === true || isformel === 1
    const docs = Array.isArray(documents) ? documents : []

    // 30 pts : statut formel + forme juridique définie (15 pts si formel
    // mais forme juridique non encore choisie - ne devrait pas arriver si
    // validerDocumentsFormalisation() a été appliqué, mais reste défensif).
    const score_statut = estFormel ? (forme_juridique ? 30 : 15) : 0

    const categoriesRequises = estFormel && forme_juridique && (CATEGORIES_DOCUMENTS as any)[forme_juridique]
        ? (CATEGORIES_DOCUMENTS as any)[forme_juridique].obligatoires as string[]
        : []
    const categoriesPresentes = new Set(docs.map((d) => d.categorie))
    const documents_obligatoires: DetailDocumentObligatoire[] = categoriesRequises.map((cat) => ({
        categorie: cat,
        libelle: LIBELLES_CATEGORIES_DOCUMENTS[cat] || cat,
        satisfait: categoriesPresentes.has(cat),
    }))
    const ratioObligatoires = categoriesRequises.length > 0
        ? documents_obligatoires.filter((d) => d.satisfait).length / categoriesRequises.length
        : 0

    const nb_documents_additionnels = docs.filter((d) => d.type === 'additionnel').length
    const nb_documents_import_export = docs.filter((d) => d.type === 'import_export').length

    // 40 pts max : 30 pts proportionnels aux obligatoires satisfaits (0 si
    // pas encore de forme juridique/documents requis) + 10 pts bonus dès
    // qu'au moins un document additionnel est fourni.
    const score_documents = Math.round((ratioObligatoires * 30 + (nb_documents_additionnels > 0 ? 10 : 0)) * 10) / 10
    const score_import_export = nb_documents_import_export > 0 ? 15 : 0
    const score_rib = ((Array.isArray(comptes_bancaires) && comptes_bancaires.length > 0) || compte_mobile_money_business === true) ? 15 : 0

    const score_total = Math.round((score_statut + score_documents + score_import_export + score_rib) * 10) / 10

    return {
        score_statut,
        score_documents,
        score_import_export,
        score_rib,
        score_total,
        palier: determinerPalier(score_total),
        documents_obligatoires,
        nb_documents_additionnels,
        nb_documents_import_export,
    }
}

/**
 * Validation à la création/demande (voir controller.cooperatives.ts add()/
 * demande()) : si formelle, la forme juridique doit être choisie parmi les
 * 3 cadres reconnus. Les documents eux-mêmes sont ajoutés PROGRESSIVEMENT
 * après coup (voir ajouterDocument()) - jamais bloquants à la création.
 */
export function validerFormalisation(isformel: any, forme_juridique: any): string | null {
    const estFormel = isformel === true || isformel === 1 || isformel === '1' || isformel === 'true'
    if (!estFormel) return null
    if (!forme_juridique || !Object.keys(CATEGORIES_DOCUMENTS).includes(forme_juridique)) {
        return `Une coopérative formelle doit préciser sa forme juridique (${Object.keys(CATEGORIES_DOCUMENTS).join(', ')}) !`
    }
    return null
}

const TYPES_DOCUMENTS: TypeDocument[] = ['obligatoire', 'additionnel', 'import_export', 'bancaire']

/** Validation d'un document ajouté progressivement (voir ajouterDocument()). */
export function validerNouveauDocument(categorie: any, type: any, fichier: any): string | null {
    if (!categorie || typeof categorie !== 'string' || !categorie.trim()) return "`categorie` est requis !"
    if (type !== undefined && !TYPES_DOCUMENTS.includes(type)) return `\`type\` doit être l'un de : ${TYPES_DOCUMENTS.join(', ')} !`
    if (!fichier) return "Le fichier du document est requis !"
    return null
}
