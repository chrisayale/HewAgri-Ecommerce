/**
 * Calcul pur (aucun accès DB) de la décision de rattachement d'un
 * agriculteur déjà enregistré ailleurs vers une NOUVELLE coopérative -
 * appelé depuis controller.members.ts attacher() après les lookups
 * nécessaires (déjà membre ici ? a-t-il déjà une coopérative principale ?).
 *
 * Règle métier (voir le flux "Oui" de l'enrôlement POS) : un rattachement
 * secondaire ne devient jamais la coopérative principale, SAUF cas de
 * données historiques anormal où le membre n'en a encore aucune (migration
 * de rattrapage - voir migrate-multiappartenance-cooperatives.js) : dans ce
 * cas ce rattachement devient principal par défaut plutôt que de laisser le
 * membre sans coopérative principale.
 */
export interface DecisionRattachement {
    autorise: boolean
    motif_rejet?: string
    est_principale: boolean
}

export function determinerRattachementMembre({
    dejaMembreDeCetteCooperative,
    aUneCooperativePrincipale,
}: {
    dejaMembreDeCetteCooperative: boolean
    aUneCooperativePrincipale: boolean
}): DecisionRattachement {
    if (dejaMembreDeCetteCooperative) {
        return {
            autorise: false,
            motif_rejet: "Ce membre est déjà rattaché à cette coopérative.",
            est_principale: false,
        }
    }
    return { autorise: true, est_principale: !aUneCooperativePrincipale }
}
