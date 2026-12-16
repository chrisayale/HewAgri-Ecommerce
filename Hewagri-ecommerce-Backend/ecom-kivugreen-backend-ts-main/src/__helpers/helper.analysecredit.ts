/**
 * Analyse d'aide à la décision bancaire (espace banque e-commerce).
 *
 * Fonctions pures, sans accès base : le contrôleur rassemble les données
 * réelles (livraisons, adhésions, KYC, crédits, ventes) et ce module les
 * résume en indicateurs lisibles par un analyste crédit.
 *
 * Règle du projet conservée (voir helper.dossierscredit.ts) : aucun montant
 * n'est inventé dans le cash flow bancable. Les livraisons sans prix réel
 * reçoivent ici une VALEUR INDICATIVE (quantité x prix de vente de la
 * coopérative pour ce produit), toujours étiquetée comme telle et tenue à
 * part du cash flow et du DSCR officiels.
 */
import { determinerSaison } from './helper.dossierscredit'

const arrondi = (n: number, d = 2) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d
const MS_JOUR = 24 * 3600 * 1000

export interface LivraisonAnalyse {
    date: string | Date
    quantite: number
    produit?: string | null
    unite?: string | null
    montant_cdf?: number | null
    prix_indicatif_cdf?: number | null
    membre?: number | string | null
}

export interface ResumeLivraisons {
    nombre: number
    quantite_totale: number
    valeur_reelle_cdf: number
    lignes_avec_prix: number
    valeur_indicative_cdf: number | null
    lignes_valorisees_indicatif: number
    premiere: string | null
    derniere: string | null
    jours_depuis_derniere: number | null
    saisons_actives: number
    par_produit: Array<{ produit: string, unite: string | null, nombre: number, quantite: number, valeur_cdf: number | null }>
    par_saison: SaisonResume[]
    par_mois: Array<{ mois: number, libelle: string, nombre: number, quantite: number, valeur_cdf: number | null }>
    tendance_pct: number | null
    revenu_annuel_indicatif_cdf: number | null
}

export interface SaisonResume {
    saison: string, code: string, annee: number, periode: string, nombre: number, quantite: number,
    valeur_cdf: number | null, prix_moyen_cdf: number | null, produits: string[], participants: number | null
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
export const MOIS_COURTS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']

/** Période calendaire d'une saison : B févr.-juin, C juil.-août, A sept.-janv. (année de début). */
export function periodeSaison(code: string, annee: number): string {
    if (code === 'B') return `févr. – juin ${annee}`
    if (code === 'C') return `juil. – août ${annee}`
    return `sept. ${annee} – janv. ${annee + 1}`
}

/** Résume les livraisons : volumes, régularité, produits, saisons, tendance. */
export function resumerLivraisons(lignes: LivraisonAnalyse[], { maintenant = new Date() }: { maintenant?: Date } = {}): ResumeLivraisons {
    const valides = lignes.filter((l) => l && l.date && !Number.isNaN(new Date(l.date).getTime()))
    const dates = valides.map((l) => new Date(l.date).getTime()).sort((a, b) => a - b)
    const valeurLigne = (l: LivraisonAnalyse) =>
        l.montant_cdf != null ? Number(l.montant_cdf) : l.prix_indicatif_cdf != null ? (Number(l.quantite) || 0) * Number(l.prix_indicatif_cdf) : null

    const produits = new Map<string, { produit: string, unite: string | null, nombre: number, quantite: number, valeur_cdf: number | null }>()
    const saisons = new Map<string, { saison: string, code: string, annee: number, nombre: number, quantite: number, valeur_cdf: number | null, produits: Set<string>, membres: Set<string> }>()
    const mois = Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, libelle: MOIS_COURTS[i], nombre: 0, quantite: 0, valeur_cdf: null as number | null }))
    let valeurReelle = 0, avecPrix = 0, valeurIndicative = 0, indicatives = 0
    for (const l of valides) {
        const q = Number(l.quantite) || 0
        const v = valeurLigne(l)
        if (l.montant_cdf != null) { valeurReelle += Number(l.montant_cdf); avecPrix += 1 }
        if (v != null) { valeurIndicative += v; if (l.montant_cdf == null) indicatives += 1 }

        const cleP = l.produit || 'Produit non précisé'
        const p = produits.get(cleP) || { produit: cleP, unite: l.unite || null, nombre: 0, quantite: 0, valeur_cdf: null }
        p.nombre += 1; p.quantite += q
        if (v != null) p.valeur_cdf = (p.valeur_cdf || 0) + v
        produits.set(cleP, p)

        const { code, annee } = determinerSaison(new Date(l.date))
        const cleS = `${annee}-${code}`
        const s = saisons.get(cleS) || { saison: `Saison ${code} ${annee}`, code, annee, nombre: 0, quantite: 0, valeur_cdf: null, produits: new Set<string>(), membres: new Set<string>() }
        s.nombre += 1; s.quantite += q
        if (v != null) s.valeur_cdf = (s.valeur_cdf || 0) + v
        if (l.produit) s.produits.add(l.produit)
        if (l.membre != null) s.membres.add(String(l.membre))
        saisons.set(cleS, s)

        const m = mois[new Date(l.date).getMonth()]
        m.nombre += 1; m.quantite += q
        if (v != null) m.valeur_cdf = (m.valeur_cdf || 0) + v
    }
    // Ordre chronologique d'une année agricole : B (févr.-juin), C (juil.-août), puis A (sept.-janv.).
    const RANG: Record<string, number> = { B: 0, C: 1, A: 2 }
    const parSaison = Array.from(saisons.values()).sort((a, b) => a.annee - b.annee || (RANG[a.code] ?? 9) - (RANG[b.code] ?? 9))
    const [avantDerniere, derniere] = parSaison.slice(-2)
    // Tendance seulement si la saison précédente a un volume significatif (>= 20 % de la moyenne),
    // sinon une saison quasi vide donne des pourcentages absurdes (+6 000 %).
    const moyenneQ = parSaison.length ? parSaison.reduce((t, x) => t + x.quantite, 0) / parSaison.length : 0
    const tendance = parSaison.length >= 2 && avantDerniere.quantite > 0 && avantDerniere.quantite >= 0.2 * moyenneQ ? arrondi(((derniere.quantite - avantDerniere.quantite) / avantDerniere.quantite) * 100, 1) : null

    // Revenu annuel indicatif : valeur moyenne par saison active x 3 saisons/an.
    const valeursSaison = parSaison.map((s) => s.valeur_cdf).filter((v): v is number => v != null)
    const revenuAnnuel = valeursSaison.length ? arrondi((valeursSaison.reduce((a, b) => a + b, 0) / valeursSaison.length) * 3, 0) : null

    return {
        nombre: valides.length,
        quantite_totale: arrondi(valides.reduce((s, l) => s + (Number(l.quantite) || 0), 0)),
        valeur_reelle_cdf: arrondi(valeurReelle, 0),
        lignes_avec_prix: avecPrix,
        valeur_indicative_cdf: avecPrix + indicatives ? arrondi(valeurIndicative, 0) : null,
        lignes_valorisees_indicatif: indicatives,
        premiere: dates.length ? iso(new Date(dates[0])) : null,
        derniere: dates.length ? iso(new Date(dates[dates.length - 1])) : null,
        jours_depuis_derniere: dates.length ? Math.max(0, Math.floor((maintenant.getTime() - dates[dates.length - 1]) / MS_JOUR)) : null,
        saisons_actives: parSaison.length,
        par_produit: Array.from(produits.values()).map((p) => ({ ...p, quantite: arrondi(p.quantite), valeur_cdf: p.valeur_cdf == null ? null : arrondi(p.valeur_cdf, 0) })).sort((a, b) => b.quantite - a.quantite),
        par_saison: parSaison.map(({ produits: prods, membres, ...s }) => ({
            ...s,
            periode: periodeSaison(s.code, s.annee),
            quantite: arrondi(s.quantite),
            valeur_cdf: s.valeur_cdf == null ? null : arrondi(s.valeur_cdf, 0),
            prix_moyen_cdf: s.valeur_cdf != null && s.quantite > 0 ? arrondi(s.valeur_cdf / s.quantite, 0) : null,
            produits: Array.from(prods),
            participants: membres.size || null,
        })),
        par_mois: mois.map((m) => ({ ...m, quantite: arrondi(m.quantite), valeur_cdf: m.valeur_cdf == null ? null : arrondi(m.valeur_cdf, 0) })),
        tendance_pct: tendance,
        revenu_annuel_indicatif_cdf: revenuAnnuel,
    }
}

/** Montant converti en CDF (les ratios se calculent dans une seule devise). */
export function enCDF(montant: number, devise: string | null | undefined, taux_change: number | null | undefined): number | null {
    const m = Number(montant) || 0
    if (String(devise || 'CDF').toUpperCase() === 'CDF') return m
    if (!taux_change || taux_change <= 0) return null
    return arrondi(m * taux_change, 0)
}

/** Mois entiers écoulés entre une date et maintenant (ancienneté). */
export function moisEcoules(depuis: string | Date | null | undefined, maintenant = new Date()): number | null {
    if (!depuis) return null
    const d = new Date(depuis)
    if (Number.isNaN(d.getTime())) return null
    return Math.max(0, (maintenant.getFullYear() - d.getFullYear()) * 12 + (maintenant.getMonth() - d.getMonth()))
}

export interface CreditHistorique { status: number, statut_remboursement?: string | null, retard_max_jours?: number | null, montant?: number | null, currency?: string | null }

/** Comportement de remboursement : clôturés, soldés, défauts, retards, encours. */
export function comportementRemboursement(credits: CreditHistorique[], taux_change?: number | null) {
    const valides = credits.filter((c) => c.status === 1)
    const soldes = valides.filter((c) => c.statut_remboursement === 'solde').length
    const defauts = valides.filter((c) => c.statut_remboursement === 'defaut').length
    const enCours = valides.filter((c) => c.statut_remboursement === 'en_cours')
    const clotures = soldes + defauts
    const encours = enCours.reduce((s, c) => s + (enCDF(Number(c.montant) || 0, c.currency, taux_change) || 0), 0)
    return {
        demandes: credits.length,
        accordes: valides.length,
        rejetes: credits.filter((c) => c.status === 3).length,
        soldes,
        defauts,
        en_cours: enCours.length,
        encours_cdf: arrondi(encours, 0),
        retard_max_jours: valides.reduce((m, c) => Math.max(m, Number(c.retard_max_jours) || 0), 0),
        taux_remboursement_pct: clotures ? arrondi((soldes / clotures) * 100, 1) : null,
    }
}

export type Recommandation = 'favorable' | 'a_examiner' | 'defavorable'
export type Classe = 'A' | 'B' | 'C' | 'D' | 'E'

export interface EntreeIndicateurs {
    type: 'membre' | 'cooperative'
    montant_cdf: number | null
    periode_mois: number
    dscr_reel?: number | null
    dscr_indicatif?: number | null
    revenu_annuel_indicatif_cdf?: number | null
    jours_depuis_derniere_livraison?: number | null
    saisons_actives?: number
    tendance_pct?: number | null
    depenses_declarees?: number
    anciennete_mois?: number | null
    kyc_verifie?: boolean
    kyc_completion_pct?: number | null
    consentement?: boolean
    cotisation_a_jour?: boolean | null
    remboursement: ReturnType<typeof comportementRemboursement>
    membres_actifs?: number | null
    formelle?: boolean | null
    /** Indice de formalisation 0-100 (helper.formalisation.ts). */
    indice_formalisation?: number | null
    /** Part des documents obligatoires fournis (0-1). */
    documents_obligatoires_ratio?: number | null
    /** Garanties chiffrées / montant demandé, en %. */
    couverture_garanties_pct?: number | null
    /** Garanties déclarées sans valeur (caution, domiciliation...). */
    garanties_non_chiffrees?: number
}

export interface CritereScore { critere: string, poids: number, points: number, max: number, justification: string }

export interface SyntheseDecision {
    score: number
    classe: Classe
    recommandation: Recommandation
    detail_score: CritereScore[]
    dscr_retenu: number | null
    dscr_source: 'reel' | 'indicatif' | null
    ratio_montant_revenu_pct: number | null
    echeance_mensuelle_cdf: number | null
    points_forts: string[]
    points_attention: string[]
    donnees_manquantes: string[]
}

export function classeScore(score: number): Classe {
    return score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'E'
}

const borne = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))
const fr = (n: number, d = 1) => String(arrondi(n, d)).replace('.', ',')

/**
 * Synthèse lisible : score sur 100 en 6 critères pondérés (remboursement 30,
 * ratios financiers 25, production 15, coopérative 10, garanties 10, KYC et
 * documents 10), classe A à E et justification. C'est une aide à l'analyse,
 * jamais une décision automatique : la banque décide.
 */
export function syntheseDecision(e: EntreeIndicateurs): SyntheseDecision {
    const forts: string[] = [], attention: string[] = [], manquantes: string[] = []
    const dscr = e.dscr_reel != null && e.dscr_reel > 0 ? e.dscr_reel : e.dscr_indicatif ?? null
    const source: 'reel' | 'indicatif' | null = e.dscr_reel != null && e.dscr_reel > 0 ? 'reel' : e.dscr_indicatif != null ? 'indicatif' : null
    const ratio = e.montant_cdf != null && e.revenu_annuel_indicatif_cdf ? arrondi((e.montant_cdf / e.revenu_annuel_indicatif_cdf) * 100, 1) : null
    const r = e.remboursement

    // 1. Comportement de remboursement (30)
    let pR: number, jR: string
    if (r.accordes === 0) { pR = 15; jR = 'Premier crédit : pas d’historique'; manquantes.push('Aucun historique de remboursement (premier crédit).') }
    else if (r.taux_remboursement_pct != null) { pR = 30 * (r.taux_remboursement_pct / 100); jR = `${fr(r.taux_remboursement_pct)} % remboursé, ${r.soldes} soldé(s), ${r.defauts} défaut(s)` }
    else { pR = 18; jR = `${r.en_cours} crédit(s) en cours, aucun clôturé` }
    if (r.retard_max_jours > 90) pR -= 12; else if (r.retard_max_jours > 30) pR -= 6
    if (r.retard_max_jours > 0) jR += ` · retard max ${r.retard_max_jours} j`
    if (r.defauts > 0) { pR = Math.min(pR, 5); attention.push(`${r.defauts} crédit(s) en défaut dans l’historique.`) }
    if (r.soldes > 0 && r.defauts === 0) forts.push(`${r.soldes} crédit(s) remboursé(s) sans défaut.`)
    if (r.retard_max_jours > 30) attention.push(`Retard de remboursement maximal de ${r.retard_max_jours} jours.`)
    if (r.en_cours > 0) attention.push(`${r.en_cours} crédit(s) encore en cours de remboursement.`)

    // 2. Ratios financiers (25)
    let pF: number, jF: string
    if (dscr == null) { pF = 5; jF = 'Aucun revenu valorisé : capacité non calculable'; manquantes.push('Aucun revenu valorisé : DSCR non calculable.') }
    else {
        pF = dscr >= 2 ? 25 : dscr >= 1.5 ? 21 : dscr >= 1.25 ? 17 : dscr >= 1.1 ? 12 : dscr >= 1 ? 7 : 2
        jF = `Capacité ${fr(dscr, 2)} ×${source === 'indicatif' ? ' (indicative)' : ''}`
        // Une capacité estimée (prix de vente, pas de prix réel) compte moins qu'une capacité prouvée.
        if (source === 'indicatif') pF *= 0.8
        const lib = `DSCR ${fr(dscr, 2)}${source === 'indicatif' ? ', indicatif' : ''}`
        if (dscr >= 1.5) forts.push(`Capacité de remboursement solide (${lib}).`)
        else if (dscr >= 1.1) forts.push(`Capacité de remboursement correcte (${lib}).`)
        else attention.push(`Capacité de remboursement tendue (${lib} < 1,1).`)
    }
    if (source === 'indicatif') attention.push('Revenus estimés au prix de vente de la coopérative : les livraisons n’ont pas de prix réel enregistré.')
    if (ratio != null) {
        jF += ` · ${fr(ratio)} % du revenu annuel`
        if (ratio <= 30) forts.push(`Montant modeste : ${fr(ratio)} % du revenu annuel estimé.`)
        else if (ratio > 60) { attention.push(`Montant élevé : ${fr(ratio)} % du revenu annuel estimé.`); pF -= 4 }
    }
    if (e.type === 'membre' && !e.depenses_declarees) { manquantes.push('Dépenses de production non déclarées : le cash flow peut être surestimé.'); jF += ' · charges non déclarées' }

    // 3. Production agricole (15)
    const sa = e.saisons_actives || 0
    let pP = sa >= 3 ? 12 : sa === 2 ? 9 : sa === 1 ? 5 : 0
    const j = e.jours_depuis_derniere_livraison
    let jP = `${sa} saison(s) active(s)`
    if (j == null) { attention.push('Aucune livraison enregistrée.'); jP += ' · aucune livraison' }
    else {
        pP += j <= 180 ? 3 : j <= 365 ? 1 : 0
        jP += ` · dernière livraison il y a ${j < 60 ? `${j} j` : `${Math.round(j / 30)} mois`}`
        if (j > 365) attention.push(`Dernière livraison il y a ${Math.round(j / 30)} mois.`)
    }
    if (sa >= 3) forts.push(`Livraisons régulières sur ${sa} saisons.`)
    if (e.tendance_pct != null) {
        jP += ` · tendance ${e.tendance_pct > 0 ? '+' : ''}${fr(e.tendance_pct)} %`
        if (e.tendance_pct <= -30) { attention.push(`Volumes en baisse de ${fr(Math.abs(e.tendance_pct))} % sur la dernière saison.`); pP -= 2 }
        if (e.tendance_pct >= 20) forts.push(`Volumes en hausse de ${fr(e.tendance_pct)} % sur la dernière saison.`)
    }

    // 4. Coopérative et gouvernance (10)
    let pC = 0, jC: string
    const anc = e.anciennete_mois
    const ancTxt = anc == null ? 'ancienneté inconnue' : anc >= 12 ? `${Math.floor(anc / 12)} an(s) d’ancienneté` : `${anc} mois d’ancienneté`
    if (e.type === 'membre') {
        if (e.cotisation_a_jour === true) { pC += 4; forts.push('Cotisation à la coopérative à jour.') }
        if (e.cotisation_a_jour === false) attention.push('Cotisation à la coopérative non à jour.')
        pC += anc == null ? 0 : anc >= 24 ? 4 : anc >= 6 ? 2 : 0
        if (e.cotisation_a_jour != null) pC += 2
        jC = `${ancTxt} · cotisation ${e.cotisation_a_jour ? 'à jour' : e.cotisation_a_jour === false ? 'en retard' : 'inconnue'}`
    } else {
        if (e.formelle) { pC += 3; forts.push('Coopérative formellement enregistrée.') } else attention.push('Coopérative informelle (pas d’enregistrement légal).')
        if (e.indice_formalisation != null) pC += 3 * (e.indice_formalisation / 100)
        const ma = e.membres_actifs ?? 0
        pC += ma >= 20 ? 2 : ma >= 10 ? 1 : 0
        pC += anc == null ? 0 : anc >= 24 ? 2 : anc >= 6 ? 1 : 0
        if (e.membres_actifs != null) (ma >= 20 ? forts : attention).push(`${ma} membre(s) actif(s).`)
        jC = `${e.formelle ? 'Formelle' : 'Informelle'} · ${ma} membres actifs · ${ancTxt}${e.indice_formalisation != null ? ` · formalisation ${fr(e.indice_formalisation, 0)}/100` : ''}`
    }
    if (anc != null) {
        if (anc >= 24) forts.push(`Ancienneté de ${Math.floor(anc / 12)} an(s).`)
        else if (anc < 6) attention.push(`Ancienneté récente (${anc} mois).`)
    }

    // 5. Garanties (10)
    const cov = e.couverture_garanties_pct
    const nc = e.garanties_non_chiffrees || 0
    let pG = cov == null || cov <= 0 ? 0 : cov >= 100 ? 10 : cov >= 65 ? 7 : cov >= 30 ? 4 : 2
    if (nc > 0) pG += 2
    const jG = cov != null && cov > 0 ? `Couverture chiffrée ${fr(cov, 0)} %${nc ? ` + ${nc} garantie(s) non chiffrée(s)` : ''}` : nc ? `${nc} garantie(s) sans valeur déclarée` : 'Aucune garantie déclarée'
    if (cov != null && cov >= 100) forts.push(`Garanties couvrant ${fr(cov, 0)} % du montant demandé.`)
    else if (!cov && !nc) attention.push('Aucune garantie proposée.')

    // 6. KYC et documents (10)
    let pK = 0, jK: string
    if (e.type === 'membre') {
        if (e.kyc_verifie) { pK += 5; forts.push('Identité vérifiée (KYC).') } else attention.push('Identité non vérifiée (KYC incomplet).')
        pK += 3 * ((e.kyc_completion_pct || 0) / 100)
        if (e.consentement) pK += 2
        jK = `${e.kyc_verifie ? 'Identité vérifiée' : 'Identité non vérifiée'} · dossier KYC ${fr(e.kyc_completion_pct || 0, 0)} % · consentement ${e.consentement ? 'recueilli' : 'absent'}`
    } else {
        const ratioDocs = e.documents_obligatoires_ratio ?? 0
        pK = 10 * ratioDocs
        jK = `${fr(ratioDocs * 100, 0)} % des pièces obligatoires fournies`
        if (ratioDocs < 1) manquantes.push('Pièces légales obligatoires incomplètes (voir la formalisation).')
    }

    const detail: CritereScore[] = [
        { critere: 'Comportement de remboursement', poids: 30, max: 30, points: borne(pR, 30), justification: jR },
        { critere: 'Ratios financiers', poids: 25, max: 25, points: borne(pF, 25), justification: jF },
        { critere: 'Production agricole', poids: 15, max: 15, points: borne(pP, 15), justification: jP },
        { critere: e.type === 'membre' ? 'Vie coopérative' : 'Coopérative et gouvernance', poids: 10, max: 10, points: borne(pC, 10), justification: jC },
        { critere: 'Garanties', poids: 10, max: 10, points: borne(pG, 10), justification: jG },
        { critere: 'KYC et documents', poids: 10, max: 10, points: borne(pK, 10), justification: jK },
    ]
    const score = detail.reduce((t, c) => t + c.points, 0)
    const recommandation: Recommandation = r.defauts > 0 || (dscr != null && dscr < 1) ? 'defavorable' : score >= 65 ? 'favorable' : score >= 45 ? 'a_examiner' : 'defavorable'
    return {
        score,
        classe: classeScore(score),
        recommandation,
        detail_score: detail,
        dscr_retenu: dscr,
        dscr_source: source,
        ratio_montant_revenu_pct: ratio,
        echeance_mensuelle_cdf: e.montant_cdf != null && e.periode_mois > 0 ? arrondi(e.montant_cdf / e.periode_mois, 0) : null,
        points_forts: forts,
        points_attention: attention,
        donnees_manquantes: manquantes,
    }
}

/** Indice de confiance : part des données clés effectivement disponibles. */
export function confianceDossier(elements: Array<{ libelle: string, present: boolean }>) {
    const presents = elements.filter((x) => x.present).length
    return {
        pct: elements.length ? Math.round((presents / elements.length) * 100) : 0,
        manquants: elements.filter((x) => !x.present).map((x) => x.libelle),
    }
}

/** Échéancier mensuel du capital (hors intérêts : le taux est fixé par la banque). */
export function echeancier({ montant, periode_mois, debut }: { montant: number, periode_mois: number, debut: Date }) {
    if (!(montant > 0) || !(periode_mois > 0)) return []
    const base = Math.floor(montant / periode_mois)
    return Array.from({ length: periode_mois }, (_, i) => {
        const d = new Date(debut.getFullYear(), debut.getMonth() + i + 2, 0) // fin du mois i+1
        return { numero: i + 1, date: iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))), montant: i === periode_mois - 1 ? montant - base * (periode_mois - 1) : base }
    })
}

export type NiveauRisque = 'Faible' | 'Moyen' | 'Élevé'
export interface Risque { risque: string, niveau: NiveauRisque, mesure: string }

/** Risques déduits des données du dossier, avec une mesure d'atténuation. */
export function risquesDossier(x: {
    type: 'membre' | 'cooperative', dscr: number | null, saisons_actives: number, part_premier_produit_pct: number | null,
    jours_depuis_derniere_livraison: number | null, couverture_garanties_pct: number | null, devise: string,
    remboursement: ReturnType<typeof comportementRemboursement>, kyc_ou_docs_complets: boolean, formelle?: boolean | null,
}): Risque[] {
    const r: Risque[] = []
    r.push(x.dscr == null
        ? { risque: 'Capacité de remboursement non prouvée', niveau: 'Élevé', mesure: 'Exiger des relevés de ventes ou mobile money avant décaissement' }
        : x.dscr < 1.25
            ? { risque: 'Capacité de remboursement serrée', niveau: x.dscr < 1 ? 'Élevé' : 'Moyen', mesure: 'Échéances placées après les récoltes, suivi à chaque saison' }
            : { risque: 'Capacité de remboursement', niveau: 'Faible', mesure: 'Suivi normal des livraisons' })
    const p = x.part_premier_produit_pct
    if (p != null) r.push(p >= 60
        ? { risque: `Dépendance à une culture (${Math.round(p)} % des volumes)`, niveau: 'Moyen', mesure: 'Diversifier les cultures sur les saisons B et C' }
        : { risque: 'Concentration des cultures', niveau: 'Faible', mesure: 'Production répartie sur plusieurs produits' })
    r.push({ risque: 'Climat et rendements', niveau: x.saisons_actives >= 3 ? 'Faible' : 'Moyen', mesure: x.saisons_actives >= 3 ? 'Production étalée sur les trois saisons' : 'Produire sur plusieurs saisons, assurance récolte à envisager' })
    if (x.jours_depuis_derniere_livraison == null || x.jours_depuis_derniere_livraison > 365)
        r.push({ risque: 'Activité récente non démontrée', niveau: 'Élevé', mesure: 'Vérifier la production de la saison en cours avant décaissement' })
    const c = x.couverture_garanties_pct
    r.push(!c ? { risque: 'Absence de garantie chiffrée', niveau: 'Élevé', mesure: 'Demander une caution, une épargne bloquée ou un warrantage' }
        : c < 65 ? { risque: `Garanties partielles (${Math.round(c)} %)`, niveau: 'Moyen', mesure: 'Compléter par une caution de la coopérative ou une épargne bloquée' }
            : { risque: 'Garanties', niveau: 'Faible', mesure: `Couverture déclarée de ${Math.round(c)} % à vérifier sur place` })
    if (String(x.devise).toUpperCase() === 'USD') r.push({ risque: 'Change (crédit en USD, revenus en CDF)', niveau: 'Moyen', mesure: 'Fixer le taux à la décision ou convertir le crédit en CDF' })
    if (x.remboursement.defauts > 0) r.push({ risque: 'Antécédent de défaut', niveau: 'Élevé', mesure: 'Exiger des garanties renforcées et un remboursement fractionné' })
    if (!x.kyc_ou_docs_complets) r.push({ risque: x.type === 'membre' ? 'Identité non vérifiée' : 'Dossier légal incomplet', niveau: 'Moyen', mesure: x.type === 'membre' ? 'Faire vérifier la pièce d’identité par la coopérative' : 'Obtenir les pièces légales manquantes avant décaissement' })
    if (x.type === 'cooperative' && x.formelle === false) r.push({ risque: 'Coopérative informelle', niveau: 'Moyen', mesure: 'Accompagner l’immatriculation au registre des sociétés coopératives' })
    return r
}
