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
        const { code, annee } = determinerSaison(new Date(l.date_production));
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
}

export interface CompositionCooperative {
    membres_actifs: number;
    femmes: number;
    // null plutôt que 0 quand il n'y a aucun membre (pas de division par 0 déguisée).
    pourcentage_femmes: number | null;
}

export function calculerCompositionCooperative(membres: MembreSource[]): CompositionCooperative {
    const membres_actifs = membres.length;
    const femmes = membres.filter((m) => m.sexe === 'F').length;
    return {
        membres_actifs,
        femmes,
        pourcentage_femmes: membres_actifs > 0 ? Math.round((femmes / membres_actifs) * 1000) / 10 : null,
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
