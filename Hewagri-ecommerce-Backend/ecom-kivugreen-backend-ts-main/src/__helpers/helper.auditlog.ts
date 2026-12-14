/**
 * Calculs/validations purs (aucun accès DB) pour le système antifraude et de
 * traçabilité - voir model.auditlogs.ts et Services.enregistrerAudit()
 * (serives.all.ts).
 */

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

/**
 * Justification obligatoire sur les actions sensibles (ex. pénalité QC,
 * reversement/rétribution manuels, modification de tarifs) - une poignée
 * de mots minimum, pas juste un caractère pour contourner le contrôle.
 */
export function validerJustification({ justification }: { justification?: string | null }): Decision {
    if (!justification || justification.trim().length < 5) {
        return { autorise: false, motif_rejet: "Une justification (5 caractères minimum) est requise pour cette action." }
    }
    return { autorise: true }
}

/** Garde-fou anti-doublon générique : une référence/transaction déjà utilisée. */
export function detecterDoublon({ dejaExistant }: { dejaExistant: boolean }): Decision {
    if (dejaExistant) return { autorise: false, motif_rejet: "Cette référence a déjà été enregistrée (doublon détecté)." }
    return { autorise: true }
}

/**
 * Incohérence de statut : une transition qui ne respecte pas l'ordre
 * attendu (ex. confirmer une livraison "ouverte" alors qu'elle n'a jamais
 * été "remise") - `ordreAutorise` liste les statuts de départ valides pour
 * atteindre `statutCible`.
 */
export function detecterIncoherenceStatut({
    statutActuel,
    statutsDepartAutorises,
}: { statutActuel: string, statutsDepartAutorises: string[] }): Decision {
    if (!statutsDepartAutorises.includes(statutActuel)) {
        return { autorise: false, motif_rejet: `Transition invalide depuis le statut actuel "${statutActuel}".` }
    }
    return { autorise: true }
}

/** Sérialise un instantané pour valeurs_avant/valeurs_apres - jamais undefined (JSON invalide). */
export function serialiserSnapshot(valeur: any): string | null {
    if (valeur === undefined || valeur === null) return null
    try { return JSON.stringify(valeur) } catch { return null }
}
