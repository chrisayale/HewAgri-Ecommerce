/**
 * Ventes attribuées à un producteur (calcul pur, sans DB - voir
 * controller.commandes.ts ventesbymember). Chaque ligne de
 * __tbl_ecom_commandeslots dit quelle quantité d'UNE ligne de commande a
 * été servie depuis un lot livré par ce membre ; les montants de la commande
 * (prix, commissions, net producteur) sont répartis au prorata de cette
 * quantité. Rien n'est estimé : une commande sans lot tracé n'apparaît pas.
 *
 * États de commande (model.commandes.ts) : 0 non payée, 1 annulée,
 * 2 en livraison, 3 payée (livrable), 4 livrée.
 */

export const ETATS_VENTE_REALISEE = [2, 3, 4]

export interface LigneLotVendu {
    id_commande: number
    qte: number                      // quantité servie depuis les lots du membre
    commande: {
        id: number
        transaction?: string | null
        state: number
        qte: number                  // quantité totale de la ligne de commande
        prix_unit?: number | null
        prix_total?: number | null
        currency?: string | null
        montant_commission_cooperative?: number | null
        montant_commission_kivugreen?: number | null
        montant_net_producteur?: number | null
        createdAt?: string | Date
        [cle: string]: any
    }
}

export interface VenteMembre {
    id_commande: number
    transaction: string | null
    state: number
    realisee: boolean
    qte_membre: number
    qte_commande: number
    part: number                     // 0..1 - part de la ligne servie par ce membre
    currency: string
    prix_unit: number
    montant_brut: number
    commission_cooperative: number
    commission_kivugreen: number
    net_producteur: number | null    // null si la commande n'a pas de net producteur snapshoté
    commande: LigneLotVendu['commande']
}

export interface SyntheseVentesMembre {
    nb_ventes: number                // lignes de commande réalisées
    nb_transactions: number
    qte_vendue: number
    chiffre_affaires: number         // CDF, ventes réalisées uniquement
    commissions: number
    net_producteur: number
    nb_en_attente_paiement: number   // state 0
    nb_annulees: number              // state 1
    par_produit: { id_produit: number | null, produit: string, qte: number, montant: number }[]
}

const arrondi = (n: number) => Math.round(n * 100) / 100

export function attribuerVentesMembre(lignes: LigneLotVendu[]): { ventes: VenteMembre[], synthese: SyntheseVentesMembre } {
    // Plusieurs lots du même membre peuvent servir la même ligne de commande.
    const parCommande = new Map<number, LigneLotVendu & { qte: number }>()
    for (const l of lignes) {
        if (!l?.commande) continue
        const prec = parCommande.get(l.id_commande)
        parCommande.set(l.id_commande, prec ? { ...prec, qte: prec.qte + (Number(l.qte) || 0) } : { ...l, qte: Number(l.qte) || 0 })
    }

    const ventes: VenteMembre[] = [...parCommande.values()].map(({ id_commande, qte, commande: c }) => {
        const qteCommande = Number(c.qte) || 0
        const part = qteCommande > 0 ? Math.min(1, qte / qteCommande) : 0
        const prixUnit = Number(c.prix_unit) || (qteCommande > 0 ? (Number(c.prix_total) || 0) / qteCommande : 0)
        const brut = c.prix_total !== null && c.prix_total !== undefined ? (Number(c.prix_total) || 0) * part : prixUnit * qte
        const comCoop = (Number(c.montant_commission_cooperative) || 0) * part
        const comKg = (Number(c.montant_commission_kivugreen) || 0) * part
        const net = c.montant_net_producteur === null || c.montant_net_producteur === undefined ? null : Number(c.montant_net_producteur) * part
        return {
            id_commande,
            transaction: c.transaction || null,
            state: Number(c.state),
            realisee: ETATS_VENTE_REALISEE.includes(Number(c.state)),
            qte_membre: qte,
            qte_commande: qteCommande,
            part: arrondi(part),
            currency: c.currency || 'CDF',
            prix_unit: prixUnit,
            montant_brut: arrondi(brut),
            commission_cooperative: arrondi(comCoop),
            commission_kivugreen: arrondi(comKg),
            net_producteur: net === null ? null : arrondi(net),
            commande: c,
        }
    }).sort((a, b) => new Date(b.commande.createdAt || 0).getTime() - new Date(a.commande.createdAt || 0).getTime())

    const realisees = ventes.filter(v => v.realisee)
    const produits = new Map<string, { id_produit: number | null, produit: string, qte: number, montant: number }>()
    for (const v of realisees) {
        const nom = v.commande.__tbl_ecom_produit?.produit || 'Produit'
        const cle = String(v.commande.id_produit ?? nom)
        const p = produits.get(cle) || { id_produit: v.commande.id_produit ?? null, produit: nom, qte: 0, montant: 0 }
        p.qte += v.qte_membre
        p.montant = arrondi(p.montant + v.montant_brut)
        produits.set(cle, p)
    }

    const synthese: SyntheseVentesMembre = {
        nb_ventes: realisees.length,
        nb_transactions: new Set(realisees.map(v => v.transaction || `#${v.id_commande}`)).size,
        qte_vendue: realisees.reduce((s, v) => s + v.qte_membre, 0),
        chiffre_affaires: arrondi(realisees.reduce((s, v) => s + v.montant_brut, 0)),
        commissions: arrondi(realisees.reduce((s, v) => s + v.commission_cooperative + v.commission_kivugreen, 0)),
        net_producteur: arrondi(realisees.reduce((s, v) => s + (v.net_producteur ?? 0), 0)),
        nb_en_attente_paiement: ventes.filter(v => v.state === 0).length,
        nb_annulees: ventes.filter(v => v.state === 1).length,
        par_produit: [...produits.values()].sort((a, b) => b.montant - a.montant),
    }
    return { ventes, synthese }
}
