/**
 * Indice de digitalisation d'une coopérative (0-100), calculé une seule
 * fois côté backend et partagé par les 3 surfaces (POS mobile, Admin web,
 * E-commerce) via controller.cooperatives.ts getonebyid()/dashboard() -
 * fonction pure (aucun accès DB), facile à tester.
 *
 * Pondération :
 * - 60 pts : ratio membres réellement enregistrés (Hasmembers) / membres
 *   déclarés par la coopérative, plafonné à 100% du ratio (jamais > 60 pts
 *   même si plus de membres sont enregistrés que déclarés - erreur de
 *   déclaration, pas un bonus). 0 pt (jamais une erreur/NaN) si aucun
 *   effectif n'a été déclaré.
 * - 20 pts : complétude du profil (5 critères égaux - paiements, comité de
 *   gestion, cultures cultivées, parcelles communautaires, frais
 *   d'adhésion/commission configurés).
 * - 20 pts : activité/traçabilité (2 critères égaux - au moins un
 *   approvisionnement enregistré, au moins une commande/vente enregistrée).
 */

export interface ProfilPourCompletude {
    mobile_money?: any[] | null
    comite_gestion?: any[] | null
    cultures_cultivees?: any[] | null
    a_parcelles_communautaires?: boolean | null
    parcelles_communautaires?: any[] | null
    frais_adhesion_montant?: number | null
    taux_commission_vente?: number | null
}

export interface DetailCompletude {
    paiements: boolean
    comite_gestion: boolean
    cultures_cultivees: boolean
    parcelles_communautaires: boolean
    frais_adhesion_commission: boolean
}

export interface DetailActivite {
    approvisionnements: boolean
    commandes: boolean
}

export interface IndiceDigitalisation {
    score_membres: number
    score_completude: number
    score_activite: number
    score_total: number
    // Ratio brut (avant pondération à 60 pts) pour l'affichage "X % des
    // membres déclarés sont enregistrés" - null si aucun effectif déclaré.
    ratio_membres_pct: number | null
    completude: DetailCompletude
    activite: DetailActivite
}

const nonVide = (arr: any): boolean => Array.isArray(arr) && arr.length > 0

export function calculerIndiceDigitalisation({
    membres_declares,
    membres_reels,
    profil,
    a_approvisionnements,
    a_commandes,
}: {
    membres_declares: number | null | undefined
    membres_reels: number
    profil: ProfilPourCompletude
    a_approvisionnements: boolean
    a_commandes: boolean
}): IndiceDigitalisation {
    const declares = Number(membres_declares) || 0
    const ratioBrut = declares > 0 ? Math.min(membres_reels / declares, 1) : null
    const ratio_membres_pct = ratioBrut !== null ? Math.round(ratioBrut * 1000) / 10 : null
    const score_membres = ratioBrut !== null ? Math.round(ratioBrut * 60 * 10) / 10 : 0

    const completude: DetailCompletude = {
        paiements: nonVide(profil.mobile_money),
        comite_gestion: nonVide(profil.comite_gestion),
        cultures_cultivees: nonVide(profil.cultures_cultivees),
        // Pas de parcelles communautaires déclarées = critère non applicable,
        // donc satisfait ; déclarées = exige qu'elles soient renseignées.
        parcelles_communautaires: !profil.a_parcelles_communautaires || nonVide(profil.parcelles_communautaires),
        frais_adhesion_commission: (Number(profil.frais_adhesion_montant) || 0) > 0 && (Number(profil.taux_commission_vente) || 0) > 0,
    }
    const criteresCompletude = Object.values(completude)
    const score_completude = Math.round((criteresCompletude.filter(Boolean).length / criteresCompletude.length) * 20 * 10) / 10

    const activite: DetailActivite = { approvisionnements: !!a_approvisionnements, commandes: !!a_commandes }
    const criteresActivite = Object.values(activite)
    const score_activite = Math.round((criteresActivite.filter(Boolean).length / criteresActivite.length) * 20 * 10) / 10

    const score_total = Math.round((score_membres + score_completude + score_activite) * 10) / 10

    return { score_membres, score_completude, score_activite, score_total, ratio_membres_pct, completude, activite }
}
