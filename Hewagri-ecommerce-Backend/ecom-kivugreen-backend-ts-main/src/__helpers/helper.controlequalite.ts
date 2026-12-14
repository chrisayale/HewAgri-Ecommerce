/**
 * Calculs/transitions purs (aucun accès DB) du contrôle qualité/quantité à
 * l'arrivée à l'entrepôt KivuGreen - voir controller.controlequalite.ts et
 * model.controlequalite.ts. Un contrôle = UNE expédition (une
 * PreparationsCommande, voir helper.preparationcommande.ts), après l'étape
 * 'en_route'.
 */

export interface Anomalie {
    description: string
    resolu: boolean
    resolu_le?: string | null
}

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

export type StatutConformite = 'en_attente' | 'conforme' | 'non_conforme'
export type StatutPaiement = 'bloque' | 'autorise' | 'programme'

/**
 * Conforme SEULEMENT si la quantité reçue couvre la quantité attendue ET
 * qu'aucune anomalie n'a été signalée. Toute anomalie - même avec quantité
 * correcte - rend l'expédition non conforme (défaut qualité, pas quantité).
 */
export function evaluerConformite({
    quantite_attendue,
    quantite_recue,
    anomalies,
}: { quantite_attendue: number, quantite_recue: number | null | undefined, anomalies?: Anomalie[] }): StatutConformite {
    if ((anomalies || []).length > 0) return 'non_conforme'
    if (quantite_recue === null || quantite_recue === undefined) return 'en_attente'
    if (quantite_recue < quantite_attendue) return 'non_conforme'
    return 'conforme'
}

export function toutesAnomaliesResolues(anomalies?: Anomalie[]): boolean {
    return (anomalies || []).every((a) => a.resolu)
}

/**
 * Déduit le statut de paiement : 'conforme' dès le départ -> autorisé
 * immédiatement. 'non_conforme' (quantité manquante et/ou anomalies) ->
 * reste bloqué tant que la pénalité n'a pas été actée (compense le
 * manquant) ET que toutes les anomalies signalées ne sont pas résolues
 * (réparation/correction confirmée) - voir resoudreAnomalie() au contrôleur.
 */
export function statutPaiementApres({
    statut_conformite,
    anomalies,
    penalite_montant,
}: { statut_conformite: StatutConformite, anomalies?: Anomalie[], penalite_montant?: number | null }): StatutPaiement {
    if (statut_conformite === 'conforme') return 'autorise'
    if (penalite_montant !== undefined && penalite_montant !== null && toutesAnomaliesResolues(anomalies)) return 'autorise'
    return 'bloque'
}

/**
 * Programmer le jour/heure de paiement (déclenche les notifications POS +
 * SMS coopérative/acheteur, voir controller.controlequalite.ts
 * programmerPaiement()) - exige que le paiement soit déjà 'autorise' (voir
 * statutPaiementApres).
 */
export function peutProgrammerPaiement({
    statut_paiement,
    date_paiement_prevue,
}: { statut_paiement: StatutPaiement, date_paiement_prevue?: string | Date | null }): Decision {
    if (statut_paiement !== 'autorise') return { autorise: false, motif_rejet: "Le paiement ne peut être programmé que lorsque le contrôle est conforme (ou la pénalité actée et toutes les anomalies résolues)." }
    if (!date_paiement_prevue) return { autorise: false, motif_rejet: "La date et l'heure prévues du paiement sont requises." }
    return { autorise: true }
}

/**
 * Conditionne le décaissement (reversement KivuGreen -> Coopérative, voir
 * controller.reversements.ts) : bloqué tant qu'au moins un contrôle
 * qualité/quantité de CETTE coopérative est encore 'bloque' (non conforme
 * ou anomalies non résolues).
 */
export function peutDecaisserCooperative({ nombreControlesBloquants }: { nombreControlesBloquants: number }): Decision {
    if (nombreControlesBloquants > 0) {
        return { autorise: false, motif_rejet: `${nombreControlesBloquants} contrôle(s) qualité/quantité non conforme(s) bloque(nt) le paiement de cette coopérative.` }
    }
    return { autorise: true }
}

export function marquerAnomalieResolue(anomalies: Anomalie[], index: number): Anomalie[] {
    return anomalies.map((a, i) => (i === index ? { ...a, resolu: true, resolu_le: new Date().toISOString() } : a))
}
