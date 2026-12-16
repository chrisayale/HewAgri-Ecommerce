/**
 * Pont entre le modèle `Credits` de la plateforme et le format
 * `credits_anterieurs` attendu par kivugreen_rapport_credit (voir son
 * README.md et kivugreen_rapport/score.py `_remboursement_base`).
 *
 * Volontairement une fonction pure (aucun accès DB ici) : facile à tester,
 * réutilisable aussi bien dans un contrôleur HTTP que dans un futur script
 * de mapping complet du dossier.
 */

export type StatutRemboursement = 'en_cours' | 'solde' | 'defaut';

export interface CreditSource {
    status: number; // workflow d'approbation : 1 = validé (seul statut pertinent ici)
    statut_remboursement?: StatutRemboursement | null;
    retard_max_jours?: number | null;
    date_validation?: string | Date | null;
    created_at?: string | Date | null;
}

export interface CreditAnterieur {
    annee: number;
    statut: StatutRemboursement;
    retard_max_jours: number;
}

/**
 * Projette les crédits d'un membre ou d'une coopérative dans le tableau
 * `credits_anterieurs` du dossier. Ne retient que les crédits VALIDÉS
 * (status === 1) dont le suivi de remboursement a été initialisé
 * (statut_remboursement non nul - voir controller.credits.validate()/
 * changestatus() qui l'initialisent automatiquement à la validation).
 * Une demande encore en attente/en examen/rejetée n'est pas un "crédit
 * antérieur" : elle n'a pas d'historique de remboursement à raconter.
 */
export function mapCreditsAnterieurs(credits: CreditSource[]): CreditAnterieur[] {
    return credits
        .filter((c) => c.status === 1 && !!c.statut_remboursement)
        .map((c) => {
            // `annee` ne sert qu'à l'affichage côté dossier (ex. "Crédit 2025
            // soldé sans retard") - on préfère la date de validation réelle,
            // avec la date de la demande en repli si elle manquait.
            const dateRef = c.date_validation || c.created_at;
            const annee = dateRef ? new Date(dateRef).getFullYear() : new Date().getFullYear();
            return {
                annee,
                statut: c.statut_remboursement as StatutRemboursement,
                retard_max_jours: c.retard_max_jours || 0,
            };
        })
        .sort((a, b) => a.annee - b.annee);
}

// --- Saisons agricoles (A/B/C) -------------------------------------------
// Même convention que kivugreen_rapport/rendu.py `_calendrier()` : Saison A
// = sept. à janv. (chevauche l'année civile), Saison B = fév.-juin,
// Saison C = juil.-août. `annee` désigne l'année de DÉBUT de la saison
// (une vente de janvier 2026 appartient à la Saison A 2025, pas 2026).

/**
 * Date de production d'une livraison. La colonne est un texte : ISO
 * (« 2024-05-24 ») pour les anciennes saisies, « jj-mm-aaaa » ou
 * « jj/mm/aaaa » pour celles du point de vente. `new Date("02-12-2026")`
 * lirait le 12 février au lieu du 2 décembre : on lit donc le format
 * explicitement. Repli sur `repli` (ex. createdAt) si illisible.
 */
export function lireDateProduction(v: any, repli?: any): Date | null {
    if (v instanceof Date && !Number.isNaN(v.getTime())) return v
    const s = String(v ?? '').trim()
    const jma = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s)
    if (jma) {
        const d = new Date(Date.UTC(Number(jma[3]), Number(jma[2]) - 1, Number(jma[1])))
        if (!Number.isNaN(d.getTime()) && d.getUTCDate() === Number(jma[1])) return d
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) { const d = new Date(s); if (!Number.isNaN(d.getTime())) return d }
    if (repli != null && repli !== v) return lireDateProduction(repli)
    return null
}

export type CodeSaison = 'A' | 'B' | 'C';

export function determinerSaison(date: Date): { code: CodeSaison; annee: number } {
    const mois = date.getMonth(); // 0 = janvier .. 11 = décembre
    const annee = date.getFullYear();
    if (mois === 0) return { code: 'A', annee: annee - 1 };
    if (mois >= 1 && mois <= 5) return { code: 'B', annee };
    if (mois >= 6 && mois <= 7) return { code: 'C', annee };
    return { code: 'A', annee };
}

export interface LivraisonSource {
    date_production: string | Date;
    qte: number;
    montant_cdf?: number | null;
}

export interface SaisonAgregat {
    code: CodeSaison;
    annee: number;
    quantite_vendue_kg: number;
    // null si AUCUNE livraison de cette saison n'a de prix réel connu -
    // jamais une estimation. Voir lignes_sans_prix pour la transparence.
    ventes_cdf: number | null;
    lignes_sans_prix: number;
}

/**
 * Agrège les livraisons d'un membre (Historiquesmembersstocks) par saison.
 * N'invente jamais un montant : une livraison sans prix réel connu (créée
 * avant l'ajout de prix_unitaire/montant_cdf) compte dans la quantité mais
 * pas dans ventes_cdf, et incrémente lignes_sans_prix pour le signaler.
 */
export function agregerSaisonsMembre(livraisons: LivraisonSource[]): SaisonAgregat[] {
    const buckets = new Map<string, SaisonAgregat>();
    for (const l of livraisons) {
        const date = lireDateProduction(l.date_production);
        if (!date) continue;
        const { code, annee } = determinerSaison(date);
        const cle = `${annee}-${code}`;
        if (!buckets.has(cle)) {
            buckets.set(cle, { code, annee, quantite_vendue_kg: 0, ventes_cdf: null, lignes_sans_prix: 0 });
        }
        const b = buckets.get(cle) as SaisonAgregat;
        b.quantite_vendue_kg += l.qte || 0;
        if (l.montant_cdf != null) {
            b.ventes_cdf = (b.ventes_cdf || 0) + l.montant_cdf;
        } else {
            b.lignes_sans_prix += 1;
        }
    }
    return Array.from(buckets.values()).sort((a, b) => a.annee - b.annee || a.code.localeCompare(b.code));
}

// --- Indicateurs coopérative ----------------------------------------------
// Seuls les deux indicateurs ci-dessous sont réellement calculables
// aujourd'hui (voir le rapport de préparation bancaire) : date de création,
// dernière AG, comité, comptabilité/audit et assurance récolte n'ont aucune
// colonne en base - ils restent une saisie manuelle (_a_completer), jamais
// une valeur devinée.

export interface MembreSource {
    sexe?: string | null;
    a_telephone?: boolean | null;
}

export interface StatistiquesTelephone {
    total: number;
    avec_telephone: number;
    sans_telephone: number;
    pourcentage_avec_telephone: number | null;
    pourcentage_sans_telephone: number | null;
}

/**
 * % de membres SANS téléphone personnel (voir model.users.ts a_telephone,
 * helper.enrolementmembre.ts) - alimente le profil coopérative (Admin/POS/
 * E-commerce). `a_telephone` est NOT NULL en base (défaut true) donc tout
 * membre compte dans l'un ou l'autre groupe, jamais de "non renseigné" ici.
 */
export function calculerStatistiquesTelephone(membres: MembreSource[]): StatistiquesTelephone {
    const total = membres.length;
    const sans_telephone = membres.filter((m) => m.a_telephone === false).length;
    const avec_telephone = total - sans_telephone;
    return {
        total,
        avec_telephone,
        sans_telephone,
        pourcentage_avec_telephone: total > 0 ? Math.round((avec_telephone / total) * 1000) / 10 : null,
        pourcentage_sans_telephone: total > 0 ? Math.round((sans_telephone / total) * 1000) / 10 : null,
    };
}

export interface CompositionCooperative {
    membres_actifs: number;
    hommes: number;
    femmes: number;
    // Membres dont `sexe` n'est ni 'M' ni 'F' (vide/autre) - isolés du
    // dénominateur des pourcentages pour qu'ils restent exacts sur les
    // seuls membres dont le genre est effectivement renseigné.
    non_renseigne: number;
    // null plutôt que 0 quand aucun membre n'a de genre renseigné (pas de
    // division par 0 déguisée).
    pourcentage_hommes: number | null;
    pourcentage_femmes: number | null;
}

export function calculerCompositionCooperative(membres: MembreSource[]): CompositionCooperative {
    const membres_actifs = membres.length;
    const hommes = membres.filter((m) => m.sexe === 'M').length;
    const femmes = membres.filter((m) => m.sexe === 'F').length;
    const non_renseigne = membres_actifs - hommes - femmes;
    const renseignes = hommes + femmes;
    return {
        membres_actifs,
        hommes,
        femmes,
        non_renseigne,
        pourcentage_hommes: renseignes > 0 ? Math.round((hommes / renseignes) * 1000) / 10 : null,
        pourcentage_femmes: renseignes > 0 ? Math.round((femmes / renseignes) * 1000) / 10 : null,
    };
}

/**
 * % des crédits 'member' CLÔTURÉS (soldés ou en défaut) remboursés sans
 * défaut, pour une coopérative - alimente cooperative.taux_remboursement_interne_pct
 * (voir score.py REMB_TAUX_INTERNE). Les crédits encore 'en_cours' ne sont
 * pas clôturés, donc exclus du calcul. null si aucun crédit membre n'a
 * encore été clôturé : pas de 0 % fabriqué en l'absence d'historique.
 */
export function calculerTauxRemboursementInterne(credits: Array<Pick<CreditSource, 'statut_remboursement'>>): number | null {
    const clotures = credits.filter((c) => c.statut_remboursement === 'solde' || c.statut_remboursement === 'defaut');
    if (clotures.length === 0) return null;
    const soldes = clotures.filter((c) => c.statut_remboursement === 'solde').length;
    return Math.round((soldes / clotures.length) * 1000) / 10;
}

// --- Saisons - profil coopérative ----------------------------------------
// Contrairement aux livraisons des membres (voir plus haut), Commandes
// (ventes marketplace de la coopérative) a DÉJÀ un prix réel figé par
// transaction (prix_total, jamais rétroactif) - pas de champ "prix inconnu"
// à gérer ici, aucune approximation nécessaire.

export interface CommandeSource {
    date: string | Date; // createdAt de la commande
    prix_total: number;
    // 0: non payée, 1: annulée, 2: en livraison, 3: possibilité livraison, 4: livrée
    state: number;
}

export interface SaisonCooperativeAgregat {
    code: CodeSaison;
    annee: number;
    ventes_cdf: number;
    // % de la VALEUR des ventes de la saison effectivement livrées (state=4),
    // pas une estimation - une commande non livrée n'est pas une vente conclue.
    ventes_verifiees_pct: number;
}

export function agregerSaisonsCooperative(commandes: CommandeSource[]): SaisonCooperativeAgregat[] {
    const buckets = new Map<string, { code: CodeSaison; annee: number; total: number; verifie: number }>();
    for (const c of commandes) {
        const { code, annee } = determinerSaison(new Date(c.date));
        const cle = `${annee}-${code}`;
        if (!buckets.has(cle)) buckets.set(cle, { code, annee, total: 0, verifie: 0 });
        const b = buckets.get(cle) as { code: CodeSaison; annee: number; total: number; verifie: number };
        const montant = c.prix_total || 0;
        b.total += montant;
        if (c.state === 4) b.verifie += montant;
    }
    return Array.from(buckets.values())
        .map((b) => ({
            code: b.code,
            annee: b.annee,
            ventes_cdf: b.total,
            ventes_verifiees_pct: b.total > 0 ? Math.round((b.verifie / b.total) * 1000) / 10 : 0,
        }))
        .sort((a, b) => a.annee - b.annee || a.code.localeCompare(b.code));
}

// --- Génération finale : complétion + validation --------------------------

/**
 * Fusionne un brouillon (voir controller.dossierscredit.ts) avec les champs
 * saisis manuellement pour UNE demande précise (montant, échéances,
 * garanties, engagements, risques, pièces, gouvernance...). `demo` est
 * TOUJOURS forcé à false ici, quoi que contienne la complétion : ce chemin
 * ne produit jamais un dossier fictif.
 */
export function appliquerCompletion(
    dossier: Record<string, any>,
    completion: Record<string, any> = {},
    urlVerificationParDefaut?: string,
): Record<string, any> {
    const d: Record<string, any> = { ...dossier };
    delete d._a_completer;

    for (const champ of ['institution', 'lieu_emission', 'taux_usd_cdf', 'url_verification']) {
        if (completion[champ] !== undefined) d[champ] = completion[champ];
    }
    if (completion.demande) d.demande = { ...d.demande, ...completion.demande };
    for (const champ of ['garanties', 'engagements', 'risques', 'pieces_jointes', 'consentement', 'signataires']) {
        if (completion[champ] !== undefined) d[champ] = completion[champ];
    }
    for (const bloc of ['cooperative', 'pieces_disponibles', 'demandeur']) {
        if (completion[bloc]) d[bloc] = { ...(d[bloc] || {}), ...completion[bloc] };
    }

    // Boucle la chaîne anti-fraude : sans ça, le QR code du PDF encode juste
    // "reference|empreinte" en texte brut (voir rendu.py `contexte()`) - avec
    // une URL de vérification, il devient un lien cliquable
    // "<url>?ref=...&h=..." qui pointe vers le nouvel endpoint public
    // GET /credits/dossier/verifier.
    if (d.url_verification === undefined && urlVerificationParDefaut) {
        d.url_verification = urlVerificationParDefaut;
    }

    d.demo = false;
    return d;
}

/**
 * Miroir volontaire de `_valider()` dans kivugreen_rapport/analyse.py :
 * mêmes champs obligatoires, pour bloquer AVANT d'appeler le script Python
 * (évite un aller-retour inutile et renvoie TOUTES les erreurs d'un coup,
 * pas seulement la première). Python reste le garde-fou final et autoritaire
 * - en cas de divergence accidentelle entre les deux, c'est lui qui tranche.
 */
export function verifierCompletudeGeneration(dossier: Record<string, any>): string[] {
    const erreurs: string[] = [];

    if (!['membre', 'cooperative'].includes(dossier.type)) {
        erreurs.push("Champ 'type' manquant ou invalide : doit valoir 'membre' ou 'cooperative'.");
    }
    for (const champ of ['reference', 'date_emission', 'saisons', 'demande']) {
        if (dossier[champ] === undefined || dossier[champ] === null) {
            erreurs.push(`Champ obligatoire manquant : '${champ}'.`);
        }
    }
    if (!Array.isArray(dossier.saisons) || dossier.saisons.length === 0) {
        erreurs.push("Le champ 'saisons' doit être une liste non vide.");
    }

    const dm = dossier.demande || {};
    for (const champ of ['montant_cdf', 'echeances']) {
        if (dm[champ] === undefined || dm[champ] === null) {
            erreurs.push(`Champ obligatoire manquant : 'demande.${champ}'.`);
        }
    }
    if (Array.isArray(dm.echeances) && dm.echeances.length === 0) {
        erreurs.push("'demande.echeances' doit contenir au moins une date.");
    }

    const [bloc, cleDate] = dossier.type === 'membre' ? ['demandeur', 'membre_depuis'] : ['cooperative', 'date_creation'];
    if (!dossier[bloc]) {
        erreurs.push(`Champ obligatoire manquant : '${bloc}'.`);
    } else if (dossier[bloc][cleDate] === undefined || dossier[bloc][cleDate] === null) {
        erreurs.push(`Champ obligatoire manquant : '${bloc}.${cleDate}'.`);
    }

    return erreurs;
}
