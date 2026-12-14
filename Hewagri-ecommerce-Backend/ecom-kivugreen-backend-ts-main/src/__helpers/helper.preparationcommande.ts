/**
 * Calculs/transitions purs (aucun accès DB) du workflow de préparation et
 * de transfert d'une commande marketplace, côté coopérative (POS) - voir
 * controller.preparationscommande.ts / model.preparationscommande.ts.
 *
 * Étapes (`etape`), dans l'ordre :
 *   nouvelle -> acceptee -> prete_transfert -> transfert_prepare -> en_route
 *   nouvelle -> refusee (fin)
 * `statut_validation_preparation` (en_attente/validee/refusee) est
 * indépendant de `etape` : une proposition refusée par KivuGreen/Admin
 * laisse `etape` à 'acceptee' (la coopérative doit reproposer un créneau).
 */

export type EtapePreparation = 'nouvelle' | 'acceptee' | 'refusee' | 'prete_transfert' | 'transfert_prepare' | 'en_route';
export type StatutValidationPreparation = 'en_attente' | 'validee' | 'refusee' | null;

export interface Decision {
    autorise: boolean
    motif_rejet?: string
}

export function peutAccepterOuRefuser({ etape }: { etape: EtapePreparation }): Decision {
    if (etape !== 'nouvelle') return { autorise: false, motif_rejet: `Cette commande a déjà été traitée (étape actuelle : ${etape}).` }
    return { autorise: true }
}

export function peutProposerPreparation({ etape }: { etape: EtapePreparation }): Decision {
    if (etape !== 'acceptee') return { autorise: false, motif_rejet: "La commande doit d'abord être acceptée avant de proposer un temps de préparation." }
    return { autorise: true }
}

export function peutValiderPreparation({ date_fin_preparation_proposee, statut_validation_preparation }: { date_fin_preparation_proposee?: Date | string | null, statut_validation_preparation: StatutValidationPreparation }): Decision {
    if (!date_fin_preparation_proposee) return { autorise: false, motif_rejet: "Aucun créneau de préparation n'a encore été proposé." }
    if (statut_validation_preparation === 'validee') return { autorise: false, motif_rejet: "Ce créneau a déjà été validé." }
    return { autorise: true }
}

export function peutConfirmerPret({ etape, statut_validation_preparation }: { etape: EtapePreparation, statut_validation_preparation: StatutValidationPreparation }): Decision {
    if (etape !== 'acceptee') return { autorise: false, motif_rejet: `Impossible de confirmer : étape actuelle "${etape}".` }
    if (statut_validation_preparation !== 'validee') return { autorise: false, motif_rejet: "Le créneau de préparation doit d'abord être validé par KivuGreen." }
    return { autorise: true }
}

export function peutPreparerTransfert({ etape }: { etape: EtapePreparation }): Decision {
    if (etape !== 'prete_transfert') return { autorise: false, motif_rejet: `Impossible de saisir le transfert : étape actuelle "${etape}".` }
    return { autorise: true }
}

export function peutDemarrerTransfert({ etape, chauffeur_nom, vehicule_plaque }: { etape: EtapePreparation, chauffeur_nom?: string | null, vehicule_plaque?: string | null }): Decision {
    if (etape !== 'transfert_prepare') return { autorise: false, motif_rejet: `Impossible de démarrer le départ : étape actuelle "${etape}".` }
    if (!chauffeur_nom || !vehicule_plaque) return { autorise: false, motif_rejet: "Le chauffeur et la plaque du véhicule doivent être renseignés avant le départ." }
    return { autorise: true }
}

/** Risque de pénalité : créneau validé dépassé sans confirmation ("prêt"). */
export function calculerRisquePenalite({ date_fin_preparation_proposee, etape, maintenant = new Date() }: { date_fin_preparation_proposee?: Date | string | null, etape: EtapePreparation, maintenant?: Date }): boolean {
    if (!date_fin_preparation_proposee) return false
    if (etape !== 'acceptee') return false
    return new Date(date_fin_preparation_proposee).getTime() < maintenant.getTime()
}

const UN_JOUR_MS = 24 * 60 * 60 * 1000;

/**
 * Rappel "quasi quotidien" : au plus un par jour glissant (24h depuis le
 * dernier), tant que le créneau proposé approche ou est dépassé sans
 * confirmation - jamais après 'prete_transfert' et suivants.
 */
export function doitEnvoyerRappel({ date_fin_preparation_proposee, dernier_rappel_le, etape, maintenant = new Date() }: { date_fin_preparation_proposee?: Date | string | null, dernier_rappel_le?: Date | string | null, etape: EtapePreparation, maintenant?: Date }): boolean {
    if (!date_fin_preparation_proposee) return false
    if (etape !== 'acceptee') return false
    if (dernier_rappel_le && (maintenant.getTime() - new Date(dernier_rappel_le).getTime()) < UN_JOUR_MS) return false
    return true
}
