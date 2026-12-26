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
import { pointsEncaissements, POINTS_ENCAISSEMENTS, RepartitionEncaissements } from './helper.encaissements'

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
    /** Saisons avec livraisons parmi les 6 dernières saisons calendaires (2 ans), saison en cours comprise. */
    saisons_recentes: number
    /** Plus longue suite de saisons sans livraison entre deux saisons actives. */
    interruption: { saisons: number, de: string, a: string } | null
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
        ...regularite(parSaison, maintenant),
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

/** Régularité : activité sur les 2 dernières années et plus longue interruption. */
function regularite(parSaison: Array<{ code: string, annee: number }>, maintenant: Date) {
    const actives = new Set(parSaison.map((x) => `${x.annee}-${x.code}`))
    let { code, annee } = determinerSaison(maintenant) as { code: string, annee: number }
    let recentes = 0
    for (let k = 0; k < 6; k++) { if (actives.has(`${annee}-${code}`)) recentes++; ({ code, annee } = saisonPrecedenteInterne(code, annee)) }
    let interruption: { saisons: number, de: string, a: string } | null = null
    for (let i = 1; i < parSaison.length; i++) {
        // Compte les saisons vides entre deux saisons actives consécutives.
        let c = parSaison[i].code, a = parSaison[i].annee, vides = 0
        const debut = { code: c, annee: a }
        ;({ code: c, annee: a } = saisonPrecedenteInterne(c, a))
        while (!(c === parSaison[i - 1].code && a === parSaison[i - 1].annee) && vides < 60) { vides++; ({ code: c, annee: a } = saisonPrecedenteInterne(c, a)) }
        if (vides > 0 && (!interruption || vides > interruption.saisons))
            interruption = { saisons: vides, de: `Saison ${parSaison[i - 1].code} ${parSaison[i - 1].annee}`, a: `Saison ${debut.code} ${debut.annee}` }
    }
    return { saisons_recentes: recentes, interruption }
}
function saisonPrecedenteInterne(code: string, annee: number) {
    return code === 'B' ? { code: 'A', annee: annee - 1 } : code === 'C' ? { code: 'B', annee } : { code: 'C', annee }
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
    saisons_recentes?: number
    interruption?: { saisons: number, de: string, a: string } | null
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
    nb_documents_deposes?: number
    /** Part des documents obligatoires fournis (0-1). */
    documents_obligatoires_ratio?: number | null
    /** Garanties chiffrées / montant demandé, en %. */
    couverture_garanties_pct?: number | null
    /** Garanties déclarées sans valeur (caution, domiciliation...). */
    garanties_non_chiffrees?: number
    /** Coopérative : ventes encaissées des 12 derniers mois par moyen de paiement. */
    encaissements?: RepartitionEncaissements | null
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
 * documents 10), classe A à E et justification. Pour une coopérative, les 25
 * points financiers se partagent entre les ratios (20) et la traçabilité des
 * encaissements (5) : le Mobile Money rapporte plus que les espèces, car
 * l'opérateur en garde la trace. C'est une aide à l'analyse,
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

    // 2 bis. Encaissements et traçabilité (5, coopérative seulement)
    let jE = 'Aucune vente encaissée sur 12 mois'
    const enc = e.encaissements
    if (e.type === 'cooperative') {
        if (!enc || enc.mobile_money.pct == null) manquantes.push('Aucune vente encaissée sur 12 mois : la part Mobile Money / espèces est inconnue.')
        else {
            const mm = enc.mobile_money.pct, cash = enc.cash.pct as number
            jE = `Mobile Money ${fr(mm)} % · espèces ${fr(cash)} % · ${enc.total.nombre} vente(s) sur 12 mois`
            if (mm >= 60) forts.push(`${fr(mm)} % des ventes payées par Mobile Money : encaissements traçables chez l’opérateur.`)
            if (cash > 40) attention.push(`${fr(cash)} % des ventes payées en espèces : montants déclarés par la coopérative, sans preuve d’un opérateur.`)
        }
    }

    // 3. Production agricole (15)
    // Régularité jugée sur les 2 dernières années (6 saisons) quand elle est
    // connue : 4 saisons actives dont 3 il y a deux ans ne valent pas une
    // production régulière.
    const sa = e.saisons_actives || 0
    const sr = e.saisons_recentes ?? sa
    let pP = sr >= 3 ? 12 : sr === 2 ? 9 : sr === 1 ? 5 : 0
    const j = e.jours_depuis_derniere_livraison
    let jP = e.saisons_recentes != null ? `${sr} saison(s) active(s) sur les 6 dernières (${sa} au total)` : `${sa} saison(s) active(s)`
    const coupure = e.interruption && e.interruption.saisons >= 2 ? e.interruption : null
    if (coupure) { pP -= 2; jP += ` · interruption de ${coupure.saisons} saisons`; attention.push(`Activité interrompue pendant ${coupure.saisons} saisons (entre ${coupure.de} et ${coupure.a}).`) }
    if (j == null) { attention.push('Aucune livraison enregistrée.'); jP += ' · aucune livraison' }
    else {
        pP += j <= 180 ? 3 : j <= 365 ? 1 : 0
        jP += ` · dernière livraison il y a ${j < 60 ? `${j} j` : `${Math.round(j / 30)} mois`}`
        if (j > 365) attention.push(`Dernière livraison il y a ${Math.round(j / 30)} mois.`)
    }
    if (sr >= 3 && !coupure) forts.push(`Livraisons régulières : ${sr} saisons actives sur les 6 dernières.`)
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
        if (e.membres_actifs != null) { if (ma >= 20) forts.push(`${ma} membres actifs.`); else attention.push(`Seulement ${ma} membre(s) actif(s) : base de production étroite.`) }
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
        if (e.documents_obligatoires_ratio == null) {
            // Forme juridique inconnue : la liste des pièces obligatoires n'existe
            // pas, on ne peut pas afficher un pourcentage. Crédit partiel par pièce déposée.
            const nb = e.nb_documents_deposes || 0
            pK = Math.min(3, nb)
            jK = `Forme juridique non précisée : pièces obligatoires non déterminables · ${nb} pièce(s) déposée(s)`
            manquantes.push('Forme juridique à préciser pour établir la liste des pièces légales obligatoires.')
        } else {
            const ratioDocs = e.documents_obligatoires_ratio
            pK = 10 * ratioDocs
            jK = `${fr(ratioDocs * 100, 0)} % des pièces obligatoires fournies`
            if (ratioDocs < 1) manquantes.push('Pièces légales obligatoires incomplètes (voir la formalisation).')
        }
    }

    const detail: CritereScore[] = [
        { critere: 'Comportement de remboursement', poids: 30, max: 30, points: borne(pR, 30), justification: jR },
        ...(e.type === 'cooperative' ? [
            { critere: 'Ratios financiers', poids: 20, max: 20, points: borne(pF * 20 / 25, 20), justification: jF },
            { critere: 'Encaissements et traçabilité', poids: POINTS_ENCAISSEMENTS, max: POINTS_ENCAISSEMENTS, points: borne(pointsEncaissements(enc), POINTS_ENCAISSEMENTS), justification: jE },
        ] : [{ critere: 'Ratios financiers', poids: 25, max: 25, points: borne(pF, 25), justification: jF }]),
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
    type: 'membre' | 'cooperative', dscr: number | null, saisons_actives: number, saisons_recentes?: number, part_premier_produit_pct: number | null,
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
    const reg = (x.saisons_recentes ?? x.saisons_actives) >= 3
    r.push({ risque: 'Climat et rendements', niveau: reg ? 'Faible' : 'Moyen', mesure: reg ? 'Production étalée sur plusieurs saisons récentes' : 'Production peu régulière : vérifier la saison en cours, assurance récolte à envisager' })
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

// ---------------------------------------------------------------------------
// Tableau saison par saison : revenus, dépenses par poste, cash flow net.
// ---------------------------------------------------------------------------

export interface LivraisonSaisonCredit extends LivraisonAnalyse {
    /** Revenu réel net de commissions (montant payé enregistré), si connu. */
    revenu_net_cdf?: number | null
}
export interface DepenseSaisonCredit { campagne?: string | null, annee?: number | null, date?: string | Date | null, poste: string, libelle: string, montant_cdf: number }

export interface LigneSaisonCredit {
    cle: string, saison: string, code: string, annee: number, periode: string
    livraisons: number, quantite: number, produits: string[], participants: number | null
    valeur_brute_cdf: number | null
    revenu_reel_cdf: number
    revenu_indicatif_cdf: number
    revenu_retenu_cdf: number
    source: 'reel' | 'indicatif' | 'mixte' | 'aucun'
    depenses_par_poste: Array<{ poste: string, libelle: string, montant_cdf: number }>
    depenses_cdf: number
    cash_flow_net_cdf: number
    marge_pct: number | null
    dans_fenetre: boolean
}

export interface TableauSaisonsCredit {
    saisons: LigneSaisonCredit[]
    fenetre: string[]
    totaux_fenetre: { revenu_cdf: number, depenses_cdf: number, cash_flow_net_cdf: number, marge_pct: number | null }
    cash_flow_moyen_saison_cdf: number | null
    revenu_moyen_saison_cdf: number | null
    saisons_sans_depenses: string[]
    service_dette_existante_saison_cdf: number
    echeance_nouvelle_saison_cdf: number | null
    dscr: number | null
    dscr_source: 'reel' | 'indicatif' | 'mixte' | null
    base_revenu: string
}

const RANG_SAISON: Record<string, number> = { B: 0, C: 1, A: 2 }
// 3 saisons agricoles par an : une saison couvre en moyenne 4 mois (même
// convention que calculerDSCRBancable, helper.cashflowbancable.ts).
const MOIS_PAR_SAISON = 4

/** Saison agricole précédente : B(n) ← A(n−1), C(n) ← B(n), A(n) ← C(n). */
export function saisonPrecedente(code: string, annee: number): { code: string, annee: number } {
    if (code === 'B') return { code: 'A', annee: annee - 1 }
    if (code === 'C') return { code: 'B', annee }
    return { code: 'C', annee }
}

/** Échéance d'un crédit ramenée à une saison (capital / nombre de saisons couvertes). */
export function echeanceParSaison(montant_cdf: number | null, periode_mois: number): number | null {
    if (!montant_cdf || montant_cdf <= 0 || !periode_mois || periode_mois <= 0) return null
    return arrondi(montant_cdf / Math.max(1, periode_mois / MOIS_PAR_SAISON), 0)
}

/**
 * Regroupe livraisons et dépenses par saison agricole et calcule, pour
 * chaque saison : revenu (réel si payé, sinon estimé), dépenses par poste,
 * cash flow net et marge. Les indicateurs de décision portent sur les
 * `fenetre` dernières saisons actives (3 = environ 12 mois), pas sur tout
 * l'historique, pour refléter l'activité actuelle.
 *
 * Revenu estimé (livraisons sans prix réel) : valeur au prix de vente de la
 * coopérative, nette de sa commission pour un membre ; pour une coopérative,
 * seule sa commission constitue son revenu propre.
 *
 * DSCR = cash flow net moyen par saison / (échéance du crédit demandé par
 * saison + échéances des crédits déjà en cours).
 */
export function tableauSaisonsCredit({
    type, livraisons, depenses, taux_commission_pct, montant_cdf, periode_mois, service_dette_existante_saison_cdf = 0, fenetre = 3, revenus_reels_saison = [],
}: {
    type: 'membre' | 'cooperative'
    livraisons: LivraisonSaisonCredit[]
    depenses: DepenseSaisonCredit[]
    taux_commission_pct: number
    montant_cdf: number | null
    periode_mois: number
    service_dette_existante_saison_cdf?: number
    fenetre?: number
    /** Revenu net réellement encaissé par saison (coopérative : ventes nettes + adhésions − rétributions − pénalités). */
    revenus_reels_saison?: Array<{ campagne: string | null, annee: number | null, montant_cdf: number }>
}): TableauSaisonsCredit {
    const t = Math.max(0, Math.min(100, Number(taux_commission_pct) || 0)) / 100
    const partRevenu = type === 'membre' ? 1 - t : t
    type B = Omit<LigneSaisonCredit, 'produits' | 'participants' | 'depenses_par_poste' | 'source' | 'cash_flow_net_cdf' | 'marge_pct' | 'dans_fenetre' | 'revenu_retenu_cdf'> & {
        produits: Set<string>, membres: Set<string>, postes: Map<string, { poste: string, libelle: string, montant_cdf: number }>, lignesReelles: number, lignesEstimees: number, reelMoteur?: boolean
    }
    const buckets = new Map<string, B>()
    const bucket = (code: string, annee: number) => {
        const cle = `${annee}-${code}`
        if (!buckets.has(cle)) buckets.set(cle, {
            cle, saison: `Saison ${code} ${annee}`, code, annee, periode: periodeSaison(code, annee), livraisons: 0, quantite: 0,
            valeur_brute_cdf: null, revenu_reel_cdf: 0, revenu_indicatif_cdf: 0, depenses_cdf: 0,
            produits: new Set(), membres: new Set(), postes: new Map(), lignesReelles: 0, lignesEstimees: 0,
        })
        return buckets.get(cle)!
    }

    for (const l of livraisons) {
        const d = new Date(l.date)
        if (Number.isNaN(d.getTime())) continue
        const { code, annee } = determinerSaison(d)
        const b = bucket(code, annee)
        b.livraisons += 1
        b.quantite += Number(l.quantite) || 0
        if (l.produit) b.produits.add(l.produit)
        if (l.membre != null) b.membres.add(String(l.membre))
        if (l.montant_cdf != null) {
            b.valeur_brute_cdf = (b.valeur_brute_cdf || 0) + Number(l.montant_cdf)
            // Revenu réel : le net payé ; pour une coopérative, sa commission sur cette vente.
            const net = l.revenu_net_cdf != null ? Number(l.revenu_net_cdf) : Number(l.montant_cdf) * (type === 'membre' ? 1 : t)
            b.revenu_reel_cdf += net
            b.lignesReelles += 1
        } else if (l.prix_indicatif_cdf != null) {
            const brut = (Number(l.quantite) || 0) * Number(l.prix_indicatif_cdf)
            b.valeur_brute_cdf = (b.valeur_brute_cdf || 0) + brut
            b.revenu_indicatif_cdf += brut * partRevenu
            b.lignesEstimees += 1
        }
    }
    // Revenu réellement encaissé (moteur bancable) : il remplace l'estimation de la
    // saison, qui sinon compterait deux fois la même vente.
    for (const r of revenus_reels_saison) {
        const code = r.campagne ? String(r.campagne).toUpperCase() : null
        if (!code || r.annee == null || !RANG_SAISON.hasOwnProperty(code) || !Number(r.montant_cdf)) continue
        const b = bucket(code, Number(r.annee))
        b.revenu_reel_cdf += Number(r.montant_cdf)
        b.lignesReelles += 1
        b.reelMoteur = true
    }
    for (const b of Array.from(buckets.values())) if (b.reelMoteur) { b.revenu_indicatif_cdf = 0; b.lignesEstimees = 0 }
    for (const dp of depenses) {
        let code = dp.campagne ? String(dp.campagne).toUpperCase() : null
        let annee = dp.annee != null ? Number(dp.annee) : null
        if ((!code || !annee) && dp.date) { const s = determinerSaison(new Date(dp.date)); code = s.code; annee = s.annee }
        if (!code || !annee || !RANG_SAISON.hasOwnProperty(code)) continue
        const b = bucket(code, annee)
        const m = Number(dp.montant_cdf) || 0
        b.depenses_cdf += m
        const p = b.postes.get(dp.poste) || { poste: dp.poste, libelle: dp.libelle, montant_cdf: 0 }
        p.montant_cdf += m
        b.postes.set(dp.poste, p)
    }

    // Fenêtre de décision : les `fenetre` saisons CALENDAIRES consécutives qui se
    // terminent à la dernière saison active (3 = 12 mois). Les saisons vides
    // de cette période comptent pour zéro : une moyenne calculée seulement sur
    // les saisons actives surestimerait le revenu d'une activité interrompue.
    const tri = (a: { annee: number, code: string }, b: { annee: number, code: string }) => a.annee - b.annee || (RANG_SAISON[a.code] ?? 9) - (RANG_SAISON[b.code] ?? 9)
    const actives = Array.from(buckets.values()).filter((b) => b.livraisons > 0 || b.depenses_cdf > 0 || b.revenu_reel_cdf).sort(tri)
    const cles = new Set<string>()
    if (actives.length) {
        let { code, annee } = actives[actives.length - 1]
        for (let k = 0; k < Math.max(1, fenetre); k++) {
            bucket(code, annee); cles.add(`${annee}-${code}`)
            ;({ code, annee } = saisonPrecedente(code, annee))
        }
    }
    const ordonnees = Array.from(buckets.values()).sort(tri)

    const saisons: LigneSaisonCredit[] = ordonnees.map((b) => {
        const revenu = b.revenu_reel_cdf + b.revenu_indicatif_cdf
        const cf = revenu - b.depenses_cdf
        return {
            cle: b.cle, saison: b.saison, code: b.code, annee: b.annee, periode: b.periode,
            livraisons: b.livraisons, quantite: arrondi(b.quantite), produits: Array.from(b.produits), participants: b.membres.size || null,
            valeur_brute_cdf: b.valeur_brute_cdf == null ? null : arrondi(b.valeur_brute_cdf, 0),
            revenu_reel_cdf: arrondi(b.revenu_reel_cdf, 0),
            revenu_indicatif_cdf: arrondi(b.revenu_indicatif_cdf, 0),
            revenu_retenu_cdf: arrondi(revenu, 0),
            source: b.lignesReelles && b.lignesEstimees ? 'mixte' : b.lignesReelles ? 'reel' : b.lignesEstimees ? 'indicatif' : 'aucun',
            depenses_par_poste: Array.from(b.postes.values()).map((p) => ({ ...p, montant_cdf: arrondi(p.montant_cdf, 0) })).sort((x, y) => y.montant_cdf - x.montant_cdf),
            depenses_cdf: arrondi(b.depenses_cdf, 0),
            cash_flow_net_cdf: arrondi(cf, 0),
            // Sans dépense déclarée, une marge de 100 % n'aurait pas de sens : non calculable.
            marge_pct: revenu > 0 && b.depenses_cdf > 0 ? arrondi((cf / revenu) * 100, 1) : null,
            dans_fenetre: cles.has(b.cle),
        }
    })

    const fen = saisons.filter((s) => s.dans_fenetre)
    const revenuF = fen.reduce((a, s) => a + s.revenu_retenu_cdf, 0)
    const depF = fen.reduce((a, s) => a + s.depenses_cdf, 0)
    const cfF = revenuF - depF
    const n = fen.length
    const echeance = echeanceParSaison(montant_cdf, periode_mois)
    const service = Math.max(0, Number(service_dette_existante_saison_cdf) || 0)
    const cfMoyen = n ? arrondi(cfF / n, 0) : null
    // n = nombre de saisons de la fenêtre, vides comprises.
    const sources = new Set(fen.filter((s) => s.source !== 'aucun').map((s) => s.source))
    const dscr_source = !sources.size || revenuF <= 0 ? null : sources.size === 1 && sources.has('reel') ? 'reel' : sources.has('reel') || sources.has('mixte') ? 'mixte' : 'indicatif'
    return {
        saisons,
        fenetre: fen.map((s) => s.saison),
        totaux_fenetre: { revenu_cdf: arrondi(revenuF, 0), depenses_cdf: arrondi(depF, 0), cash_flow_net_cdf: arrondi(cfF, 0), marge_pct: revenuF > 0 && depF > 0 ? arrondi((cfF / revenuF) * 100, 1) : null },
        cash_flow_moyen_saison_cdf: cfMoyen,
        revenu_moyen_saison_cdf: n ? arrondi(revenuF / n, 0) : null,
        saisons_sans_depenses: fen.filter((s) => s.revenu_retenu_cdf > 0 && s.depenses_cdf === 0).map((s) => s.saison),
        service_dette_existante_saison_cdf: arrondi(service, 0),
        echeance_nouvelle_saison_cdf: echeance,
        dscr: echeance && cfMoyen != null && dscr_source ? arrondi(Math.max(cfMoyen, 0) / (echeance + service), 2) : null,
        dscr_source,
        base_revenu: type === 'membre'
            ? `revenu du membre net de la commission de la coopérative (${arrondi(t * 100, 1)} %)`
            : `commission de la coopérative (${arrondi(t * 100, 1)} %) sur les livraisons de ses membres`,
    }
}
