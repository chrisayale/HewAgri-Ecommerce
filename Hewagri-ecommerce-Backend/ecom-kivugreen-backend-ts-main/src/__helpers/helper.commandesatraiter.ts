import { calculerRisquePenalite, EtapePreparation } from "./helper.preparationcommande"

/**
 * File "Commandes à traiter" de la coopérative (POS) : une ligne par
 * transaction, construite à partir des VRAIES lignes Commandes, enrichie de
 * l'expédition (PreparationsCommande) quand elle existe.
 *
 * Avant, la liste ne lisait que PreparationsCommande : une commande payée ou en
 * livraison sans ligne de préparation (commandes antérieures au workflow,
 * données importées) était comptée à l'accueil mais absente de l'écran.
 *
 * Phases (une seule par transaction, de la plus urgente à la plus avancée) :
 *  - nouvelle     : expédition à accepter ou refuser
 *  - preparation  : acceptée, créneau à proposer / valider / confirmer
 *  - transfert    : prête, transfert saisi ou marchandise en route
 *  - a_livrer     : payée, à remettre au livreur (sans expédition)
 *  - livraison    : remise au livreur, livraison à confirmer
 *  - livree / annulee / refusee / non_payee : plus rien à faire ici
 */
export type PhaseCommande = 'nouvelle' | 'preparation' | 'transfert' | 'a_livrer' | 'livraison' | 'livree' | 'annulee' | 'refusee' | 'non_payee'

export const PHASES_A_TRAITER: PhaseCommande[] = ['nouvelle', 'preparation', 'transfert', 'a_livrer', 'livraison']

const ORDRE_PHASE: Record<PhaseCommande, number> = {
    nouvelle: 0, preparation: 1, transfert: 2, a_livrer: 3, livraison: 4, non_payee: 5, livree: 6, refusee: 7, annulee: 8,
}

/** État global d'une transaction à partir de ses lignes (0 non payée, 1 annulée, 2 en livraison, 3 payée, 4 livrée). */
export function etatTransaction(etats: number[]): number | null {
    const actifs = etats.filter((e) => e !== 1)
    if (!etats.length) return null
    if (!actifs.length) return 1
    if (actifs.includes(3)) return 3
    if (actifs.includes(2)) return 2
    if (actifs.includes(0)) return 0
    return 4
}

export function phaseCommande(etape: EtapePreparation | null | undefined, etat: number | null): PhaseCommande {
    if (etape === 'refusee') return 'refusee'
    if (etat === 1) return 'annulee'
    if (etat === 4) return 'livree'
    if (etat === 2) return 'livraison'
    if (etape === 'nouvelle') return 'nouvelle'
    if (etape === 'acceptee') return 'preparation'
    if (etape === 'prete_transfert' || etape === 'transfert_prepare' || etape === 'en_route') return 'transfert'
    if (etat === 0) return 'non_payee'
    return 'a_livrer'
}

export function assemblerCommandesATraiter({ preparations, lignes, maintenant = new Date() }: {
    preparations: any[], lignes: any[], maintenant?: Date
}) {
    const parTransaction = new Map<string, any[]>()
    for (const l of lignes) {
        if (!l?.transaction) continue
        if (!parTransaction.has(l.transaction)) parTransaction.set(l.transaction, [])
        parTransaction.get(l.transaction)!.push(l)
    }

    const vus = new Set<string>()
    const bruts: any[] = []
    for (const p of preparations) {
        vus.add(p.transaction)
        bruts.push({ ...p, lignes: parTransaction.get(p.transaction) || [] })
    }
    // Commandes payées ou en livraison sans expédition : elles restent à traiter.
    for (const [transaction, ls] of parTransaction) {
        if (vus.has(transaction)) continue
        if (!ls.some((l) => l.state === 2 || l.state === 3)) continue
        bruts.push({ id: null, transaction, id_cooperative: ls[0].id_cooperative, etape: null, lignes: ls })
    }

    const rows = bruts.map((r) => {
        const ls: any[] = r.lignes
        const etat_commande = etatTransaction(ls.map((l) => Number(l.state)))
        const phase = phaseCommande(r.etape, etat_commande)
        const actives = ls.filter((l) => Number(l.state) !== 1)
        const montant_total = actives.reduce((s, l) => s + (Number(l.prix_total) || 0), 0)
        const dates = ls.map((l) => new Date(l.createdAt).getTime()).filter((t) => !isNaN(t))
        const premiere = ls[0] || {}
        return {
            ...r,
            etat_commande,
            phase,
            a_traiter: PHASES_A_TRAITER.includes(phase),
            montant_total,
            currency: premiere.currency || 'CDF',
            nb_produits: actives.length,
            date_commande: dates.length ? new Date(Math.min(...dates)) : (r.createdAt || null),
            client: premiere.__tbl_ecom_user || null,
            type_livraison: premiere.__tbl_ecom_typelivraison || null,
            risque_penalite: r.etape ? calculerRisquePenalite({ date_fin_preparation_proposee: r.date_fin_preparation_proposee, etape: r.etape, maintenant }) : false,
        }
    })

    rows.sort((a, b) => (Number(b.a_traiter) - Number(a.a_traiter))
        || (ORDRE_PHASE[a.phase as PhaseCommande] - ORDRE_PHASE[b.phase as PhaseCommande])
        || (new Date(b.date_commande || 0).getTime() - new Date(a.date_commande || 0).getTime()))

    const synthese = {
        a_traiter: rows.filter((r) => r.a_traiter).length,
        par_phase: rows.reduce((acc: Record<string, number>, r) => { acc[r.phase] = (acc[r.phase] || 0) + 1; return acc }, {}),
        montant_a_traiter: rows.filter((r) => r.a_traiter).reduce((s, r) => s + r.montant_total, 0),
        en_retard: rows.filter((r) => r.risque_penalite).length,
    }
    return { rows, synthese }
}
