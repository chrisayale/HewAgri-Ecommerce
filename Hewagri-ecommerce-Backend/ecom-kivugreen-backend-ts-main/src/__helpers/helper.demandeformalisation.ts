/**
 * Demandes de formalisation adressées par une coopérative au Guichet unique
 * (service de l'État) - fonctions pures, utilisées par
 * controller.formalisation.ts.
 *
 * Cycle : soumise -> en_cours (prise en charge par un agent) ->
 * complement_demande (pièce ou précision manquante, la coopérative répond)
 * -> completee | rejetee. La coopérative peut annuler tant que la demande
 * n'est pas prise en charge (ou quand un complément lui est demandé).
 * Chaque document délivré par le Guichet s'ajoute aux documents de la
 * coopérative, validé d'office (source 'guichet').
 */
import { CATEGORIES_DOCUMENTS, LIBELLES_CATEGORIES_DOCUMENTS, idDocument } from './helper.formalisation'

export type StatutDemande = 'soumise' | 'en_cours' | 'complement_demande' | 'completee' | 'rejetee' | 'annulee'

export const LIBELLES_STATUTS_DEMANDE: Record<StatutDemande, string> = {
    soumise: 'Soumise',
    en_cours: 'En cours de traitement',
    complement_demande: 'Complément demandé',
    completee: 'Terminée',
    rejetee: 'Rejetée',
    annulee: 'Annulée',
}

export const STATUTS_DEMANDE_ACTIFS: StatutDemande[] = ['soumise', 'en_cours', 'complement_demande']

// Pièces que le Guichet unique (ou les services qu'il coordonne) délivre et
// qu'une coopérative peut demander.
export const LIBELLES_DOCUMENTS_ETAT: Record<string, string> = {
    certificat_rscoop: LIBELLES_CATEGORIES_DOCUMENTS.certificat_rscoop,
    recepisse_depot_rscoop: LIBELLES_CATEGORIES_DOCUMENTS.recepisse_depot_rscoop,
    rccm: LIBELLES_CATEGORIES_DOCUMENTS.rccm,
    id_nat: LIBELLES_CATEGORIES_DOCUMENTS.id_nat,
    nif: "Numéro d'Impôt (NIF - DGI)",
    attestation_fiscale: LIBELLES_CATEGORIES_DOCUMENTS.attestation_fiscale,
    affiliation_cnss: 'Affiliation à la CNSS',
    attestation_enregistrement: LIBELLES_CATEGORIES_DOCUMENTS.attestation_enregistrement,
    arrete_ministeriel: LIBELLES_CATEGORIES_DOCUMENTS.arrete_ministeriel,
    agrement_tutelle: LIBELLES_CATEGORIES_DOCUMENTS.agrement_tutelle,
    attestation_reconnaissance: LIBELLES_CATEGORIES_DOCUMENTS.attestation_reconnaissance,
}
export const CATEGORIES_DOCUMENTS_ETAT = Object.keys(LIBELLES_DOCUMENTS_ETAT)

export function libelleDocument(categorie: string): string {
    return LIBELLES_DOCUMENTS_ETAT[categorie] || LIBELLES_CATEGORIES_DOCUMENTS[categorie] || categorie
}

/** Liste JSON éventuellement reçue en texte (multipart / anciens clients). */
export function lireListe(v: any): any[] {
    if (Array.isArray(v)) return v
    if (typeof v === 'string' && v.trim()) {
        try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return v.split(',').map((x) => x.trim()).filter(Boolean) }
    }
    return []
}

export function validerNouvelleDemande(corps: any): { erreur?: string, valeurs?: { documents_demandes: string[], forme_juridique_visee: string | null, message: string | null } } {
    const docs = Array.from(new Set(lireListe(corps?.documents_demandes).map((x) => String(x).trim()).filter(Boolean)))
    if (!docs.length) return { erreur: 'Sélectionnez au moins un document à demander au Guichet unique.' }
    const inconnus = docs.filter((d) => !CATEGORIES_DOCUMENTS_ETAT.includes(d))
    if (inconnus.length) return { erreur: `Document non délivré par le Guichet unique : ${inconnus.join(', ')}.` }
    const forme = typeof corps?.forme_juridique_visee === 'string' && corps.forme_juridique_visee.trim() ? corps.forme_juridique_visee.trim() : null
    if (forme && !Object.keys(CATEGORIES_DOCUMENTS).includes(forme)) return { erreur: `Forme juridique inconnue (${Object.keys(CATEGORIES_DOCUMENTS).join(', ')}).` }
    const message = typeof corps?.message === 'string' && corps.message.trim() ? corps.message.trim() : null
    if (message && message.length > 1000) return { erreur: 'Le message ne doit pas dépasser 1000 caractères.' }
    return { valeurs: { documents_demandes: docs, forme_juridique_visee: forme, message } }
}

export type ActionDemande = 'prendre_en_charge' | 'demander_complement' | 'repondre' | 'delivrer' | 'terminer' | 'rejeter' | 'annuler'

const TRANSITIONS: Record<ActionDemande, { depuis: StatutDemande[], vers: StatutDemande | null, acteur: 'guichet' | 'cooperative' }> = {
    prendre_en_charge: { depuis: ['soumise'], vers: 'en_cours', acteur: 'guichet' },
    demander_complement: { depuis: ['en_cours'], vers: 'complement_demande', acteur: 'guichet' },
    delivrer: { depuis: ['en_cours', 'complement_demande'], vers: null, acteur: 'guichet' },
    terminer: { depuis: ['en_cours'], vers: 'completee', acteur: 'guichet' },
    rejeter: { depuis: ['soumise', 'en_cours', 'complement_demande'], vers: 'rejetee', acteur: 'guichet' },
    repondre: { depuis: ['complement_demande'], vers: 'en_cours', acteur: 'cooperative' },
    annuler: { depuis: ['soumise', 'complement_demande'], vers: 'annulee', acteur: 'cooperative' },
}

/** Contrôle d'une action sur une demande : null si permise, sinon le message. */
export function verifierAction(action: ActionDemande, statut: any, message?: any): string | null {
    const t = TRANSITIONS[action]
    if (!t) return 'Action inconnue.'
    if (!t.depuis.includes(statut)) {
        return `Action impossible : la demande est « ${LIBELLES_STATUTS_DEMANDE[statut as StatutDemande] || statut} ».`
    }
    const texte = typeof message === 'string' ? message.trim() : ''
    if ((action === 'demander_complement' || action === 'rejeter') && texte.length < 5) {
        return action === 'rejeter' ? 'Indiquez le motif du rejet (la coopérative le verra).' : 'Précisez ce que la coopérative doit compléter.'
    }
    if (action === 'repondre' && texte.length < 2) return 'Écrivez une réponse pour le Guichet unique.'
    return null
}

export function statutApres(action: ActionDemande, statut: StatutDemande): StatutDemande {
    return TRANSITIONS[action]?.vers || statut
}

/** Référence lisible : GU-2026-000012. */
export function referenceDemande(id: number, date: Date = new Date()): string {
    return `GU-${date.getFullYear()}-${String(id).padStart(6, '0')}`
}

export interface EtapeHistorique { date: string, statut: StatutDemande, action: string, par?: number | null, nom?: string | null, message?: string | null }

export function ajouterHistorique(historique: any, etape: EtapeHistorique): EtapeHistorique[] {
    return [...lireListe(historique), etape]
}

/**
 * Avancement : pour chaque document demandé, la pièce délivrée par le
 * Guichet (documents de la coopérative avec demande_reference = référence).
 */
export function avancementDemande(demande: { reference: string, documents_demandes: any }, documentsCooperative: any) {
    const docs = (Array.isArray(documentsCooperative) ? documentsCooperative : []).filter((d) => d && d.source === 'guichet' && d.demande_reference === demande.reference)
    const pieces = lireListe(demande.documents_demandes).map((categorie: string) => {
        const doc = [...docs].reverse().find((d) => d.categorie === categorie)
        return {
            categorie,
            libelle: libelleDocument(categorie),
            delivre: !!doc,
            document: doc ? { id: idDocument(doc), fichier: doc.fichier, libelle: doc.libelle, date_ajout: doc.date_ajout, numero: doc.numero || null } : null,
        }
    })
    const delivres = pieces.filter((p) => p.delivre).length
    return { pieces, delivres, total: pieces.length, pourcentage: pieces.length ? Math.round((delivres / pieces.length) * 100) : 0 }
}
