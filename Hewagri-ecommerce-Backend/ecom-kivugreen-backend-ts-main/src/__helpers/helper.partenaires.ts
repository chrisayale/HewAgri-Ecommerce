/**
 * Calculs/textes purs (aucun accès DB) partagés par controller.banks.ts et
 * controller.partenaires.ts - création de compte (PIN + SMS) à la
 * validation d'une demande de partenariat (banque ou autre partenaire).
 */

export interface DecisionTransitionStatut {
    autorise: boolean
    motif_rejet?: string
}

// Seules les demandes 'en_attente' peuvent être validées/rejetées - jamais
// une ligne déjà 'active'/'rejetee'/'inactive' (évite un double traitement).
export function peutTraiterDemande({ statut }: { statut: string }): DecisionTransitionStatut {
    if (statut !== 'en_attente') {
        return { autorise: false, motif_rejet: `Cette demande a déjà été traitée (statut actuel : ${statut}).` }
    }
    return { autorise: true }
}

export function construireMessageCompteCree({ identifiant, pin, nom }: { identifiant: string, pin: string, nom: string }): string {
    return `Bonjour ${nom}, votre compte partenaire KivuGreen-HewAgri a été créé. Identifiant : ${identifiant}, code PIN : ${pin}. Connectez-vous puis changez votre mot de passe dès que possible.`
}
