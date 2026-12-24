/**
 * Statut formel/informel, forme juridique (droit congolais/OHADA) et
 * indice de formalisation d'une coopérative - fonctions pures (aucun accès
 * DB), partagées par controller.cooperatives.ts (add()/demande()/update()/
 * getonebyid()/dashboard()) et donc par les 3 surfaces (POS, Admin,
 * E-commerce) qui consomment ces mêmes endpoints.
 */

export type FormeJuridique = 'scoops' | 'scoop_ca' | 'faitiere' | 'societe' | 'gie' | 'asbl_ong'

// Documents MINIMUM obligatoires par forme juridique.
// - Formes coopératives : Acte uniforme OHADA relatif au droit des sociétés
//   coopératives (AUSCOOP) et Manuel des procédures d'immatriculation du
//   SNCOOP (Service National des Coopératives et Organisations Paysannes,
//   Ministère du Développement Rural, autorité chargée du Registre des
//   Sociétés Coopératives - décret n°20/007 du 09/03/2020). Demande
//   d'immatriculation dans le mois de la constitution (art. 75) avec, sous
//   peine de rejet, 2 copies des statuts et la liste des membres du comité
//   de gestion ou du conseil (art. 76) ; SCOOPS : 5 membres minimum,
//   constitution décidée en assemblée générale constitutive (art. 204) ;
//   SCOOP-CA : 15 membres minimum, apports déposés dans une institution
//   financière au nom de la coopérative.
// - Autres cadres (anciennes formes, conservées pour les coopératives déjà
//   enregistrées) : AUSCGIE pour société/GIE, cadre associatif pour ASBL/ONG.
// D'autres documents peuvent être ajoutés progressivement (type 'additionnel').
export const CATEGORIES_DOCUMENTS: Record<FormeJuridique, { libelle: string, obligatoires: string[], membres_min?: number }> = {
    scoops: { libelle: 'Société coopérative simplifiée (SCOOPS)', membres_min: 5, obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_comite_gestion', 'liste_cooperateurs', 'certificat_rscoop'] },
    scoop_ca: { libelle: "Société coopérative avec conseil d'administration (SCOOP-CA)", membres_min: 15, obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_conseil_administration', 'liste_cooperateurs', 'attestation_depot_apports', 'certificat_rscoop'] },
    faitiere: { libelle: 'Société coopérative faîtière (union, fédération, confédération)', obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_cooperatives_membres', 'certificat_rscoop'] },
    societe: { libelle: 'Société (SARL/SA - AUSCGIE OHADA)', obligatoires: ['statuts', 'rccm', 'id_nat', 'attestation_fiscale'] },
    gie: { libelle: "Groupement d'Intérêt Économique (GIE - OHADA)", obligatoires: ['statuts', 'attestation_enregistrement', 'id_nat'] },
    asbl_ong: { libelle: 'ASBL / ONG', obligatoires: ['statuts', 'arrete_ministeriel', 'id_nat'] },
}

export const LIBELLES_CATEGORIES_DOCUMENTS: Record<string, string> = {
    statuts: 'Statuts',
    rccm: 'Registre de Commerce et du Crédit Mobilier (RCCM)',
    id_nat: "Numéro d'identification nationale (Id. Nat.)",
    attestation_fiscale: 'Attestation fiscale',
    attestation_enregistrement: "Attestation d'enregistrement (GIE)",
    arrete_ministeriel: "Arrêté ministériel (personnalité juridique ASBL/ONG)",
    pv_ag_constitutive: "Procès-verbal de l'assemblée générale constitutive",
    liste_comite_gestion: 'Liste des membres du comité de gestion',
    liste_conseil_administration: "Liste des membres du conseil d'administration",
    liste_cooperateurs: 'Liste des coopérateurs et de leurs apports',
    liste_cooperatives_membres: 'Liste des coopératives membres',
    attestation_depot_apports: "Attestation de dépôt des apports (institution financière)",
    certificat_rscoop: "Certificat d'immatriculation au Registre des Sociétés Coopératives (SNCOOP)",
    recepisse_depot_rscoop: 'Récépissé de dépôt du dossier d’immatriculation (SNCOOP)',
    agrement_tutelle: "Agrément de l'autorité de tutelle technique",
    reglement_interieur: 'Règlement intérieur',
    attestation_reconnaissance: "Attestation de reconnaissance (autorité locale / Développement rural)",
}

// Pièces acceptées comme « document légal » au dépôt de la demande
// (controller.cooperatives.ts demande()) : au moins UNE est exigée, les
// autres s'ajoutent ensuite progressivement (ajouterDocument()). Une
// coopérative informelle peut fournir une attestation de reconnaissance.
export const CATEGORIES_DOCUMENT_LEGAL_CREATION = [
    'statuts', 'pv_ag_constitutive', 'certificat_rscoop', 'recepisse_depot_rscoop', 'attestation_reconnaissance',
    'agrement_tutelle', 'rccm', 'attestation_enregistrement', 'arrete_ministeriel', 'id_nat',
]
const MIMES_DOCUMENT_LEGAL = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const EXTENSIONS_DOCUMENT_LEGAL = /\.(pdf|jpe?g|png|webp)$/i

/**
 * Format d'une pièce : PDF ou image. L'extension est contrôlée en plus du type
 * MIME (déclaré par le client) car le fichier est enregistré puis servi avec
 * l'extension d'origine : un .html s'exécuterait chez l'administrateur.
 */
export function validerFormatDocument(fichier: any): string | null {
    if (Array.isArray(fichier)) return 'Un seul fichier à la fois.'
    const mimeRefuse = fichier?.mimetype && !MIMES_DOCUMENT_LEGAL.includes(fichier.mimetype)
    const extensionRefusee = typeof fichier?.name === 'string' && !EXTENSIONS_DOCUMENT_LEGAL.test(fichier.name)
    return mimeRefuse || extensionRefusee ? 'Le document légal doit être un PDF ou une image (jpg, png, webp) !' : null
}

/** Validation du document légal obligatoire joint à la demande de création. */
export function validerDocumentLegalCreation(categorie: any, fichier: any): string | null {
    if (!fichier) return "Joignez au moins un document légal de la coopérative (statuts, PV de l'assemblée constitutive, certificat ou récépissé SNCOOP, attestation de reconnaissance…) !"
    if (!categorie || !CATEGORIES_DOCUMENT_LEGAL_CREATION.includes(categorie)) {
        return `Type de document légal invalide (${CATEGORIES_DOCUMENT_LEGAL_CREATION.join(', ')}) !`
    }
    return validerFormatDocument(fichier)
}

/** Nombre minimum de membres imposé par la forme coopérative (SCOOPS 5, SCOOP-CA 15). */
export function validerMembresMinimum(isformel: any, forme_juridique: any, nombre_membres: any): string | null {
    const estFormel = isformel === true || isformel === 1 || isformel === '1' || isformel === 'true'
    const forme = estFormel ? (CATEGORIES_DOCUMENTS as any)[forme_juridique] : null
    if (!forme?.membres_min || nombre_membres === undefined || nombre_membres === null || nombre_membres === '') return null
    const n = parseInt(nombre_membres)
    if (!isNaN(n) && n < forme.membres_min) return `Une ${forme.libelle} compte au moins ${forme.membres_min} membres !`
    return null
}

export type TypeDocument = 'obligatoire' | 'additionnel' | 'import_export' | 'bancaire'

export type StatutDocument = 'en_attente' | 'valide' | 'rejete'

export interface DocumentCooperative {
    id?: string
    categorie: string
    type?: TypeDocument
    libelle?: string
    fichier: string
    date_ajout?: string
    // Vérification par l'administration (voir verifierDocument()). Un document
    // sans statut (déposé avant la vérification) est « en_attente ».
    statut?: StatutDocument
    motif_rejet?: string | null
    date_verification?: string | null
    verifie_par?: number | null
    // 'cooperative' (POS / demande) ou 'guichet' (délivré par le Guichet unique,
    // validé d'office) ; demande_reference relie la pièce à sa demande.
    source?: 'cooperative' | 'guichet'
    demande_reference?: string | null
    ajoute_par?: number | null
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
    // Pièces manquantes à fournir pour améliorer la cote, par priorité.
    recommandations: string[]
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
    // Seules les pièces VALIDÉES par l'administration (ou délivrées par le
    // Guichet unique) comptent : une pièce en attente ou rejetée n'améliore
    // pas l'indice.
    const docs = (Array.isArray(documents) ? documents : []).filter(estDocumentValide)

    // 30 pts : statut formel + forme juridique définie (15 pts si formel
    // mais forme juridique non encore choisie - ne devrait pas arriver si
    // validerDocumentsFormalisation() a été appliqué, mais reste défensif).
    // Informelle mais engagée dans la formalisation (au moins un document
    // légal déjà fourni : attestation de reconnaissance, récépissé…) : 5 pts.
    const aDocumentLegal = docs.some((d) => CATEGORIES_DOCUMENT_LEGAL_CREATION.includes(d.categorie))
    const score_statut = estFormel ? (forme_juridique ? 30 : 15) : (aDocumentLegal ? 5 : 0)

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

    const recommandations: string[] = []
    if (!estFormel) recommandations.push("Faire immatriculer la coopérative au Registre des Sociétés Coopératives (SNCOOP) sous forme SCOOPS ou SCOOP-CA")
    else if (!forme_juridique) recommandations.push('Préciser la forme juridique de la coopérative')
    documents_obligatoires.filter((d) => !d.satisfait).forEach((d) => recommandations.push(`Ajouter : ${d.libelle}`))
    if (nb_documents_additionnels === 0) recommandations.push("Ajouter un document complémentaire (agrément de tutelle, règlement intérieur, Id. Nat.…)")
    if (score_rib === 0) recommandations.push('Déclarer un compte bancaire ou un compte Mobile Money professionnel')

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
        recommandations,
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
    return validerFormatDocument(fichier)
}

// ---------------------------------------------------------------------------
// Vérification des documents (administration)
// ---------------------------------------------------------------------------

export const LIBELLES_STATUTS_DOCUMENT: Record<StatutDocument, string> = {
    en_attente: 'En attente de vérification',
    valide: 'Validé',
    rejete: 'Rejeté',
}

/** Statut effectif : une pièce déposée avant la vérification est « en_attente ». */
export function statutDocument(d: any): StatutDocument {
    return d?.statut === 'valide' || d?.statut === 'rejete' ? d.statut : 'en_attente'
}

export function estDocumentValide(d: any): boolean {
    return statutDocument(d) === 'valide'
}

/**
 * Identifiant stable d'une pièce. Les nouvelles pièces reçoivent un uuid ; une
 * pièce plus ancienne est identifiée par son fichier (nom tiré au hasard à
 * l'upload, donc unique) - aucune migration des données nécessaire.
 */
export function idDocument(d: any): string {
    if (typeof d?.id === 'string' && d.id) return d.id
    const f = String(d?.fichier || '')
    let h = 5381
    for (let i = 0; i < f.length; i++) h = ((h << 5) + h + f.charCodeAt(i)) >>> 0
    return `f${h.toString(36)}${f.length.toString(36)}`
}

/** Pièces avec id, statut et libellé toujours renseignés (lecture). */
export function normaliserDocuments(documents: any): Array<DocumentCooperative & { id: string, statut: StatutDocument, libelle: string }> {
    const docs = Array.isArray(documents) ? documents : []
    return docs.filter((d) => d && d.fichier).map((d) => ({
        ...d,
        id: idDocument(d),
        statut: statutDocument(d),
        libelle: d.libelle || LIBELLES_CATEGORIES_DOCUMENTS[d.categorie] || d.categorie,
    }))
}

/**
 * Décision de l'administration sur une pièce : renvoie la nouvelle liste ou
 * une erreur. Une pièce peut être revue (rejetée puis validée après
 * vérification, par exemple) ; le motif est obligatoire pour un rejet.
 */
export function appliquerVerification(documents: any, iddocument: string, { decision, motif, par, date }: { decision: any, motif?: any, par?: number | null, date?: string }): { documents?: any[], document?: any, erreur?: string, code?: number } {
    if (decision !== 'valide' && decision !== 'rejete') return { erreur: "La décision doit être « valide » ou « rejete ».", code: 406 }
    const motifPropre = typeof motif === 'string' ? motif.trim() : ''
    if (decision === 'rejete' && motifPropre.length < 3) return { erreur: 'Précisez le motif du rejet : la coopérative le verra pour corriger son document.', code: 406 }
    const docs = Array.isArray(documents) ? documents : []
    const index = docs.findIndex((d) => d && idDocument(d) === iddocument)
    if (index < 0) return { erreur: 'Document introuvable pour cette coopérative.', code: 404 }
    const document = {
        ...docs[index],
        id: idDocument(docs[index]),
        statut: decision,
        motif_rejet: decision === 'rejete' ? motifPropre.slice(0, 500) : null,
        date_verification: date || new Date().toISOString(),
        verifie_par: par ?? null,
    }
    const copie = [...docs]
    copie[index] = document
    return { documents: copie, document }
}

/** Compte des pièces par statut (tableaux de bord). */
export function compterDocuments(documents: any): Record<StatutDocument, number> {
    const r: Record<StatutDocument, number> = { en_attente: 0, valide: 0, rejete: 0 }
    for (const d of normaliserDocuments(documents)) r[d.statut]++
    return r
}
