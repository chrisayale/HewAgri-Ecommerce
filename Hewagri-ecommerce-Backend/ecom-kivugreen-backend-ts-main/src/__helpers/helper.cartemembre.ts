/**
 * Calculs purs (aucun accès DB) pour la carte membre PVC physique (achat
 * payant, 1 an de validité) - voir controller.cartesmembres.ts et
 * model.hasmembers.ts (date_achat_carte/date_expiration_carte/
 * statut_paiement_carte). Distinct de `carte`, l'identifiant QR généré
 * gratuitement à l'enrôlement (voir helper.multiappartenance.ts).
 */

export type StatutCarte = 'non_achetee' | 'active' | 'expiree';

const UN_AN_EN_MS = 365 * 24 * 60 * 60 * 1000;

export function calculerExpirationCarte({ date_achat }: { date_achat: Date }): Date {
    return new Date(date_achat.getTime() + UN_AN_EN_MS);
}

export function determinerStatutCarte({
    date_achat_carte,
    date_expiration_carte,
    maintenant = new Date(),
}: {
    date_achat_carte?: Date | string | null
    date_expiration_carte?: Date | string | null
    maintenant?: Date
}): StatutCarte {
    if (!date_achat_carte || !date_expiration_carte) return 'non_achetee'
    const expiration = new Date(date_expiration_carte)
    return expiration.getTime() >= maintenant.getTime() ? 'active' : 'expiree'
}

export function peutCommanderCarte({ statut_carte }: { statut_carte: StatutCarte }): boolean {
    return statut_carte !== 'active'
}

export interface PrixCarteConverti {
    montant: number
    devise: 'CDF' | 'USD'
}

/**
 * Le prix de référence (Configs.prix_carte_membre) est TOUJOURS en CDF
 * (devise principale) - même convention que Services.converterDevise
 * (diviser par taux_change pour convertir CDF -> USD).
 */
export function calculerPrixCarteDevise({
    prix_carte_cdf,
    devise,
    taux_change,
}: { prix_carte_cdf: number, devise: string, taux_change: number }): PrixCarteConverti {
    const d = (devise || 'CDF').trim().toUpperCase()
    if (d === 'USD') {
        const taux = taux_change || 2800
        return { montant: parseFloat((prix_carte_cdf / taux).toFixed(2)), devise: 'USD' }
    }
    return { montant: prix_carte_cdf, devise: 'CDF' }
}

export interface DecisionNumeroPaiement {
    autorise: boolean
    motif_rejet?: string
    numero: string
}

/**
 * "Mon numéro" (celui du membre) ou "Autre numéro à préciser" - voir
 * l'exigence POS (choix de la devise + choix du numéro) sur TOUT paiement
 * (carte membre, adhésion, etc.).
 */
export function resoudreNumeroPaiement({
    mode,
    numero_membre,
    numero_autre,
}: { mode: 'moi' | 'autre', numero_membre?: string, numero_autre?: string }): DecisionNumeroPaiement {
    if (mode === 'autre') {
        if (!numero_autre) return { autorise: false, motif_rejet: "Préciser le numéro à utiliser pour ce paiement.", numero: '' }
        return { autorise: true, numero: numero_autre }
    }
    if (!numero_membre) return { autorise: false, motif_rejet: "Ce membre n'a aucun numéro de téléphone enregistré.", numero: '' }
    return { autorise: true, numero: numero_membre }
}
