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

/**
 * Synthèse de la caisse de rétribution d'UNE coopérative (écran POS
 * « Caisse de rétribution ») : solde dû par membre et par devise, avec le
 * même calcul que calculerRecapitulatifMembre(). Les livraisons antérieures
 * au snapshot montant_net_producteur ne sont pas comptées dans le dû : elles
 * sont signalées (nombre + valeur brute qte × prix) pour régularisation.
 */
export interface LivraisonCaisse { TblEcomUserId: number, montant_net_producteur: number | null, currency: string | null, qte?: number | null, prix_unitaire?: number | null, createdAt?: any }
export interface RetributionCaisse extends LigneRetribution { id_membre: number, createdAt?: any, mode?: string, reference?: string }

export function syntheseCaisseCooperative({ membres, livraisons, retributions }: {
    membres: { id: number, nom?: string, postnom?: string, prenom?: string, phone?: string, carte?: string }[],
    livraisons: LivraisonCaisse[],
    retributions: RetributionCaisse[],
}) {
    const devises: ('CDF' | 'USD')[] = ['CDF', 'USD']
    const temps = (d: any) => { const t = new Date(d).getTime(); return Number.isFinite(t) ? t : 0 }
    const lignes = membres.map((m) => {
        const liv = livraisons.filter((l) => Number(l.TblEcomUserId) === Number(m.id))
        const ret = retributions.filter((r) => Number(r.id_membre) === Number(m.id))
        const recap = calculerRecapitulatifMembre({ livraisons: liv, retributions: ret })
        const sansNet = liv.filter((l) => l.montant_net_producteur === null || l.montant_net_producteur === undefined)
        const brutNonCompte: Record<string, number> = {}
        for (const l of sansNet) {
            const v = (Number(l.qte) || 0) * (Number(l.prix_unitaire) || 0)
            if (v > 0) { const d = l.currency === 'USD' ? 'USD' : 'CDF'; brutNonCompte[d] = (brutNonCompte[d] || 0) + v }
        }
        const derniereLiv = liv.reduce((t, l) => Math.max(t, temps(l.createdAt)), 0)
        const reussies = ret.filter((r) => r.statut === 'reussi')
        const dernierPai = reussies.reduce((t, r) => Math.max(t, temps(r.createdAt)), 0)
        const solde = devises.some((d) => recap[d].solde_restant > 0.005)
        return {
            id: m.id, nom: m.nom || '', postnom: m.postnom || '', prenom: m.prenom || '', phone: m.phone || '', carte: m.carte || '',
            recapitulatif: recap,
            statut: solde ? 'a_payer' : liv.length ? (sansNet.length === liv.length ? 'a_regulariser' : 'a_jour') : 'sans_livraison',
            nb_livraisons: liv.length, livraisons_sans_net: sansNet.length, brut_non_compte: brutNonCompte,
            nb_paiements: reussies.length, paiements_en_attente: ret.filter((r) => r.statut === 'en_attente').length,
            derniere_livraison: derniereLiv ? new Date(derniereLiv).toISOString() : null,
            dernier_paiement: dernierPai ? new Date(dernierPai).toISOString() : null,
        }
    })
    const rang: Record<string, number> = { a_payer: 0, a_regulariser: 1, a_jour: 2, sans_livraison: 3 }
    lignes.sort((a, b) => (rang[a.statut] - rang[b.statut]) || (b.recapitulatif.CDF.solde_restant - a.recapitulatif.CDF.solde_restant) || (b.recapitulatif.USD.solde_restant - a.recapitulatif.USD.solde_restant))

    const totaux = Object.fromEntries(devises.map((d) => [d, {
        total_du: lignes.reduce((s, l) => s + l.recapitulatif[d].total_du, 0),
        total_deja_paye: lignes.reduce((s, l) => s + l.recapitulatif[d].total_deja_paye, 0),
        solde_restant: lignes.reduce((s, l) => s + Math.max(0, l.recapitulatif[d].solde_restant), 0),
    }])) as Record<'CDF' | 'USD', RecapitulatifDeviseMembre>
    const debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0)
    const payeMois: Record<string, number> = {}
    retributions.filter((r) => r.statut === 'reussi' && temps(r.createdAt) >= debutMois.getTime()).forEach((r) => {
        const d = r.currency === 'USD' ? 'USD' : 'CDF'; payeMois[d] = (payeMois[d] || 0) + (Number(r.montant) || 0)
    })
    return {
        totaux,
        membres_a_payer: lignes.filter((l) => l.statut === 'a_payer').length,
        membres_a_regulariser: lignes.filter((l) => l.livraisons_sans_net > 0).length,
        livraisons_sans_net: lignes.reduce((s, l) => s + l.livraisons_sans_net, 0),
        paye_ce_mois: payeMois,
        paiements_en_attente: retributions.filter((r) => r.statut === 'en_attente').length,
        membres: lignes,
    }
}
