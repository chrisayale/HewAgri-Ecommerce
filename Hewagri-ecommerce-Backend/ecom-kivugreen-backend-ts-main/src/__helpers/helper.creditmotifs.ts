/**
 * Demande de crédit agricole : motifs (objet du financement) et garanties
 * proposées - référentiels uniques partagés par le POS, l'admin et le
 * dossier de crédit (kivugreen_rapport_credit : `demande.objet` et
 * `garanties[]`, voir controller.dossierscredit.ts).
 *
 * Fonctions pures, sans accès DB.
 */

export interface ElementReferentiel { code: string; libelle: string; groupe: string; aide?: string }

// --- Motifs : besoins de financement d'un agriculteur / d'une coopérative --
export const MOTIFS_CREDIT: ElementReferentiel[] = [
    { code: 'semences', libelle: 'Semences et plants', groupe: 'Intrants', aide: 'Semences améliorées, boutures, plants' },
    { code: 'engrais', libelle: 'Engrais et amendements', groupe: 'Intrants', aide: 'NPK, urée, chaux, compost' },
    { code: 'phytosanitaires', libelle: 'Produits phytosanitaires', groupe: 'Intrants', aide: 'Traitements contre maladies et ravageurs' },
    { code: 'preparation_sol', libelle: 'Préparation du sol et labour', groupe: 'Production', aide: 'Défrichage, labour, billonnage' },
    { code: 'main_oeuvre', libelle: "Main-d'œuvre agricole", groupe: 'Production', aide: 'Plantation, sarclage, récolte' },
    { code: 'location_terre', libelle: 'Location ou extension de terre', groupe: 'Production' },
    { code: 'irrigation', libelle: 'Irrigation et eau', groupe: 'Équipement', aide: 'Pompe, tuyaux, arrosage' },
    { code: 'materiel', libelle: 'Petit matériel agricole', groupe: 'Équipement', aide: 'Houes, machettes, pulvérisateurs' },
    { code: 'post_recolte', libelle: 'Séchage, stockage et conditionnement', groupe: 'Après récolte', aide: 'Bâches, sacs, magasin' },
    { code: 'transformation', libelle: 'Transformation des produits', groupe: 'Après récolte', aide: 'Moulin, décortiqueuse, presse' },
    { code: 'transport', libelle: 'Transport et commercialisation', groupe: 'Après récolte' },
    { code: 'elevage', libelle: 'Élevage', groupe: 'Diversification', aide: 'Animaux, aliments, soins vétérinaires' },
    { code: 'certification', libelle: 'Certification et qualité', groupe: 'Diversification', aide: 'Bio, commerce équitable, analyses' },
    { code: 'fonds_roulement', libelle: 'Fonds de roulement / collecte', groupe: 'Diversification', aide: 'Préfinancement de la collecte' },
]

// --- Garanties proposables (format dossier : { libelle, valeur_cdf, statut })
export const GARANTIES_CREDIT: ElementReferentiel[] = [
    { code: 'caution_cooperative', libelle: 'Caution de la coopérative', groupe: 'Cautions' },
    { code: 'caution_solidaire', libelle: 'Caution solidaire (groupe de membres)', groupe: 'Cautions' },
    { code: 'avaliste', libelle: "Aval d'une personne (avaliste)", groupe: 'Cautions' },
    { code: 'epargne_bloquee', libelle: 'Épargne bloquée / dépôt de garantie', groupe: 'Financières' },
    { code: 'domiciliation_ventes', libelle: 'Domiciliation des ventes à la coopérative', groupe: 'Financières', aide: 'Remboursement prélevé sur les livraisons' },
    { code: 'recolte_future', libelle: 'Nantissement de la récolte à venir', groupe: 'Production' },
    { code: 'warrantage', libelle: 'Warrantage (stock entreposé)', groupe: 'Production' },
    { code: 'materiel', libelle: 'Nantissement de matériel ou équipement', groupe: 'Biens' },
    { code: 'betail', libelle: 'Bétail', groupe: 'Biens' },
    { code: 'titre_foncier', libelle: "Titre foncier / certificat d'enregistrement", groupe: 'Foncier' },
    { code: 'foncier_coutumier', libelle: 'Attestation foncière coutumière', groupe: 'Foncier' },
]

export const CODE_AUTRE = 'autre'
const MAX_AUTRE = 200
const MAX_MOTIF_TEXTE = 255 // colonne historique `motif` (VARCHAR 255)

export interface GarantieDeclaree { code: string; libelle: string; valeur_cdf: number | null }

export interface DecisionMotifsGaranties {
    valide: boolean
    motif_rejet?: string
    motifs: string[]            // codes du référentiel (+ 'autre')
    motif_autre: string | null
    motif_texte: string         // version lisible, stockée dans `motif`
    a_garantie: boolean | null  // null = question non posée (anciens clients)
    garanties: GarantieDeclaree[]
}

const texte = (v: any) => (typeof v === 'string' ? v.trim() : '')
const enListe = (v: any): any[] => {
    if (Array.isArray(v)) return v
    if (typeof v === 'string' && v.trim().startsWith('[')) { try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch (e) { return [] } }
    return []
}
const enBooleen = (v: any): boolean | null => {
    if (v === true || v === 'true' || v === 1 || v === '1' || v === 'oui') return true
    if (v === false || v === 'false' || v === 0 || v === '0' || v === 'non') return false
    return null
}

/**
 * Valide et normalise motifs + garanties d'une demande.
 * - Nouveau formulaire (`motifs` fourni) : au moins un motif ; « autre »
 *   exige sa précision ; la question des garanties est obligatoire et, si
 *   « oui », au moins une garantie (« autre » précisée).
 * - Ancien client (seulement `motif` en texte) : accepté tel quel.
 */
export function normaliserMotifsGaranties(body: any): DecisionMotifsGaranties {
    const rejet = (motif_rejet: string): DecisionMotifsGaranties =>
        ({ valide: false, motif_rejet, motifs: [], motif_autre: null, motif_texte: '', a_garantie: null, garanties: [] })

    const codesMotifs = enListe(body?.motifs).map(String)
    const nouveauFormulaire = body?.motifs !== undefined

    if (!nouveauFormulaire) {
        const libre = texte(body?.motif)
        if (!libre) return rejet('Le motif du crédit est requis.')
        return { valide: true, motifs: [], motif_autre: null, motif_texte: libre.slice(0, MAX_MOTIF_TEXTE), a_garantie: enBooleen(body?.a_garantie), garanties: [] }
    }

    // --- Motifs
    const connus = new Set(MOTIFS_CREDIT.map(m => m.code))
    const motifs = [...new Set(codesMotifs)].filter(c => connus.has(c) || c === CODE_AUTRE)
    if (motifs.length !== new Set(codesMotifs).size) return rejet('Un ou plusieurs motifs sélectionnés sont inconnus.')
    const motif_autre = texte(body?.motif_autre).slice(0, MAX_AUTRE) || null
    if (motifs.length === 0) return rejet('Sélectionnez au moins un motif de crédit.')
    if (motifs.includes(CODE_AUTRE) && !motif_autre) return rejet('Précisez l\'autre motif du crédit.')

    const libellesMotifs = motifs.filter(c => c !== CODE_AUTRE).map(c => MOTIFS_CREDIT.find(m => m.code === c)!.libelle)
    if (motifs.includes(CODE_AUTRE) && motif_autre) libellesMotifs.push(motif_autre)
    const motif_texte = libellesMotifs.join(', ').slice(0, MAX_MOTIF_TEXTE)

    // --- Garanties
    const a_garantie = enBooleen(body?.a_garantie)
    if (a_garantie === null) return rejet('Indiquez si le demandeur propose une garantie (oui ou non).')
    let garanties: GarantieDeclaree[] = []
    if (a_garantie) {
        const brutes = enListe(body?.garanties)
        const vues = new Set<string>()
        for (const g of brutes) {
            const code = String(typeof g === 'string' ? g : g?.code || '')
            if (!code || vues.has(code)) continue
            vues.add(code)
            const ref = GARANTIES_CREDIT.find(x => x.code === code)
            if (!ref && code !== CODE_AUTRE) return rejet('Une ou plusieurs garanties sélectionnées sont inconnues.')
            const libelle = ref ? ref.libelle : texte(g?.libelle || body?.garantie_autre).slice(0, MAX_AUTRE)
            if (!libelle) return rejet('Précisez l\'autre garantie proposée.')
            const v = parseFloat(g?.valeur_cdf)
            if (g?.valeur_cdf !== undefined && g?.valeur_cdf !== null && g?.valeur_cdf !== '' && (!isFinite(v) || v < 0)) {
                return rejet(`Valeur estimée invalide pour « ${libelle} ».`)
            }
            garanties.push({ code, libelle, valeur_cdf: isFinite(v) && v > 0 ? Math.round(v) : null })
        }
        if (garanties.length === 0) return rejet('Sélectionnez au moins une garantie, ou répondez « Non ».')
    }

    return { valide: true, motifs, motif_autre, motif_texte, a_garantie, garanties }
}

/**
 * Projection d'une demande de crédit (ligne DB) vers le dossier de crédit
 * kivugreen_rapport_credit : `demande` (objet, montant CDF, durée) et
 * `garanties` (déclarées par le demandeur, à vérifier par l'agent).
 * `garanties` vaut undefined si la question n'a jamais été posée (ancienne
 * demande) : le champ reste alors « à compléter ».
 */
export function projeterDemandeDossier(credit: any, taux_usd_cdf?: number): { demande: Record<string, any>; garanties?: any[] } {
    const demande: Record<string, any> = {}
    if (!credit) return { demande }
    if (credit.motif) demande.objet = String(credit.motif)
    if (credit.periode_remboursement) demande.duree_mois = Number(credit.periode_remboursement)
    const montant = Number(credit.montant)
    if (isFinite(montant) && montant > 0) {
        const devise = String(credit.currency || 'CDF').toUpperCase()
        if (devise === 'CDF') demande.montant_cdf = Math.round(montant)
        else if (devise === 'USD' && Number(taux_usd_cdf) > 0) demande.montant_cdf = Math.round(montant * Number(taux_usd_cdf))
    }
    const lireJSON = (v: any) => { if (Array.isArray(v)) return v; try { return v ? JSON.parse(v) : null } catch (e) { return null } }
    const garantiesDb = lireJSON(credit.garanties)
    if (credit.a_garantie === null || credit.a_garantie === undefined) return { demande }
    const garanties = (credit.a_garantie && Array.isArray(garantiesDb) ? garantiesDb : []).map((g: any) => ({
        libelle: g.libelle,
        valeur_cdf: g.valeur_cdf ?? null,
        statut: g.valeur_cdf ? 'Déclarée par le demandeur, valeur estimée à vérifier' : 'Déclarée par le demandeur, à vérifier',
    }))
    return { demande, garanties }
}
