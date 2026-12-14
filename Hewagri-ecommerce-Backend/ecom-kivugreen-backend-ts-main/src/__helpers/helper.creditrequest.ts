/**
 * Calculs/décisions purs (aucun accès DB) pour la demande de crédit agricole
 * (coopérative ou membre) - voir controller.credits.ts add(). Centralise la
 * logique auparavant dupliquée/absente : cible coopérative forcée depuis le
 * token de l'appelant (jamais depuis le body, sauf super_admin), type de
 * crédit déduit de façon cohérente, validations de base.
 */

export interface DecisionCooperativeCible {
    autorise: boolean
    motif_rejet?: string
    id_cooperative?: number
}

export function resoudreCooperativeCible({
    callerIdCooperative,
    bodyIdCooperative,
    isSuperAdmin,
}: { callerIdCooperative?: number, bodyIdCooperative?: number, isSuperAdmin: boolean }): DecisionCooperativeCible {
    if (isSuperAdmin) {
        const id = bodyIdCooperative || callerIdCooperative
        if (!id) return { autorise: false, motif_rejet: "Préciser id_cooperative." }
        return { autorise: true, id_cooperative: id }
    }
    if (!callerIdCooperative) return { autorise: false, motif_rejet: "Aucune coopérative associée à votre compte." }
    return { autorise: true, id_cooperative: callerIdCooperative }
}

export interface DecisionTypeCredit {
    type_credit: 'cooperative' | 'member'
    id_membre_final: number | null
}

export function determinerTypeCredit({
    id_member,
    type_credit,
}: { id_member?: number | string | null, type_credit?: string }): DecisionTypeCredit {
    const isCooperativeCredit = !id_member || type_credit === 'cooperative'
    return {
        type_credit: isCooperativeCredit ? 'cooperative' : 'member',
        id_membre_final: isCooperativeCredit ? null : Number(id_member),
    }
}

export interface DecisionValidationMontant {
    valide: boolean
    motif_rejet?: string
}

export function validerDemandeCredit({
    montant,
    periode_remboursement,
}: { montant: number, periode_remboursement: number }): DecisionValidationMontant {
    if (!montant || montant <= 0) return { valide: false, motif_rejet: "Le montant doit être supérieur à 0." }
    if (!periode_remboursement || periode_remboursement <= 0) return { valide: false, motif_rejet: "La période de remboursement doit être supérieure à 0." }
    return { valide: true }
}

export interface DecisionCiblageBanques {
    valide: boolean
    motif_rejet?: string
    banques_cibles: number[] | null
}

/**
 * Normalise le ciblage bancaire d'une demande de crédit (voir
 * controller.credits.ts add()) : par défaut (champ absent/vide/non un
 * tableau) => null, c'est-à-dire TOUTES les banques partenaires reçoivent
 * l'alerte. Un tableau non vide restreint explicitement à ces banques
 * (ids entiers positifs uniquement - jamais une valeur arbitraire).
 */
export function normaliserBanquesCibles({ banques_cibles }: { banques_cibles?: unknown }): DecisionCiblageBanques {
    if (banques_cibles === undefined || banques_cibles === null) return { valide: true, banques_cibles: null }
    if (!Array.isArray(banques_cibles)) return { valide: false, motif_rejet: "banques_cibles doit être un tableau d'identifiants de banques.", banques_cibles: null }
    if (banques_cibles.length === 0) return { valide: true, banques_cibles: null }
    const ids = banques_cibles.map((v) => parseInt(v as any, 10))
    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
        return { valide: false, motif_rejet: "banques_cibles doit contenir uniquement des identifiants de banques valides.", banques_cibles: null }
    }
    return { valide: true, banques_cibles: Array.from(new Set(ids)) }
}

/**
 * Visibilité d'une demande de crédit pour UNE banque donnée (voir
 * controller.credits.ts listPourBanque()/dashboardBanque()) : toujours
 * visible si aucun ciblage (null/tableau vide = toutes les banques),
 * sinon seulement si son id figure explicitement dans banques_cibles.
 */
export function estVisiblePourBanque({ banques_cibles, id_bank }: { banques_cibles?: number[] | null, id_bank: number }): boolean {
    if (!banques_cibles || !Array.isArray(banques_cibles) || banques_cibles.length === 0) return true
    return banques_cibles.includes(id_bank)
}
