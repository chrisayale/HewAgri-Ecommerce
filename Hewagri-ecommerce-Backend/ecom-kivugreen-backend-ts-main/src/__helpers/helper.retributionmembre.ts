/**
 * Calculs/validations purs (aucun accès DB) pour la caisse de rétribution
 * membre (Coopérative -> Producteur/Agriculteur) - voir
 * controller.retributions.ts et model.retributions.ts. Distinct de
 * helper.reversement.ts (KivuGreen -> Coopérative).
 */

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

/**
 * Rétribution CASH : montant > 0. Si retrait par un tiers (procuration),
 * exige en plus le nom complet du mandataire, sa photo ET l'image de la
 * procuration - le membre lui-même n'a besoin d'aucune preuve supplémentaire
 * (la pièce jointe du reçu signé reste, elle, toujours facultative).
 */
export function validerRetributionCash({
    montant,
    est_retrait_tiers,
    nom_mandataire,
    photo_mandataire_presente,
    procuration_presente,
}: {
    montant: number
    est_retrait_tiers: boolean
    nom_mandataire?: string
    photo_mandataire_presente: boolean
    procuration_presente: boolean
}): Decision {
    if (!montant || montant <= 0) return { autorise: false, motif_rejet: "Le montant à payer doit être supérieur à 0." }
    if (est_retrait_tiers) {
        if (!nom_mandataire || !nom_mandataire.trim()) return { autorise: false, motif_rejet: "Le nom complet de la personne qui retire l'argent est requis." }
        if (!photo_mandataire_presente) return { autorise: false, motif_rejet: "La photo de la personne qui retire l'argent est requise." }
        if (!procuration_presente) return { autorise: false, motif_rejet: "L'image de la procuration est requise." }
    }
    return { autorise: true }
}

/**
 * Rétribution MOBILE MONEY : montant > 0, numéro de téléphone destinataire,
 * numéro de transaction (unicité vérifiée côté contrôleur, pas ici) et
 * capture d'écran du message de paiement OBLIGATOIRE.
 */
export function validerRetributionMobileMoney({
    montant,
    telephone_destinataire,
    numero_transaction,
    capture_ecran_presente,
}: { montant: number, telephone_destinataire?: string, numero_transaction?: string, capture_ecran_presente: boolean }): Decision {
    if (!montant || montant <= 0) return { autorise: false, motif_rejet: "Le montant à payer doit être supérieur à 0." }
    if (!telephone_destinataire || !telephone_destinataire.trim()) return { autorise: false, motif_rejet: "Le numéro de téléphone du membre est requis." }
    if (!numero_transaction || !numero_transaction.trim()) return { autorise: false, motif_rejet: "Le numéro de transaction est requis." }
    if (!capture_ecran_presente) return { autorise: false, motif_rejet: "La capture d'écran du paiement Mobile Money est obligatoire." }
    return { autorise: true }
}

export interface LigneLivraisonMembre {
    montant_net_producteur: number | null
    currency: string | null
}

export interface LigneRetribution {
    montant: number
    currency: string
    statut: string
}

export interface RecapitulatifDeviseMembre {
    total_du: number
    total_deja_paye: number
    solde_restant: number
}

/**
 * Récapitulatif financier PAR membre (voir controller.retributions.ts
 * recapitulatif()) - un bloc par devise (CDF principal / USD secondaire) :
 * total dû sur les livraisons (montant_net_producteur snapshoté à chaque
 * réception, voir model.histories.ts), déjà rétribué (rétributions 'reussi'
 * uniquement), et le solde restant qui en découle.
 */
export function calculerRecapitulatifMembre({
    livraisons,
    retributions,
}: { livraisons: LigneLivraisonMembre[], retributions: LigneRetribution[] }): Record<'CDF' | 'USD', RecapitulatifDeviseMembre> {
    const init = (): RecapitulatifDeviseMembre => ({ total_du: 0, total_deja_paye: 0, solde_restant: 0 })
    const recap: Record<'CDF' | 'USD', RecapitulatifDeviseMembre> = { CDF: init(), USD: init() }

    for (const l of livraisons) {
        const d = l.currency === 'USD' ? 'USD' : 'CDF'
        recap[d].total_du += Number(l.montant_net_producteur) || 0
    }
    for (const r of retributions) {
        if (r.statut !== 'reussi') continue
        const d = r.currency === 'USD' ? 'USD' : 'CDF'
        recap[d].total_deja_paye += Number(r.montant) || 0
    }
    recap.CDF.solde_restant = recap.CDF.total_du - recap.CDF.total_deja_paye
    recap.USD.solde_restant = recap.USD.total_du - recap.USD.total_deja_paye

    return recap
}
