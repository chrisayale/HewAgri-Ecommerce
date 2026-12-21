/**
 * Demandes d'achat (appels d'offres des clients) - calcul pur, aucun accès DB.
 *
 * Un client publie ce qu'il veut acheter (produit du catalogue ou autre,
 * quantité, prix unitaire visé, conditions de livraison et de paiement,
 * date limite) ; toutes les coopératives sont prévenues (WhatsApp / SMS et
 * POS) et peuvent répondre par une offre ; le client retient l'offre qui lui
 * convient. Voir controller.demandesachat.ts et model.demandesachat.ts.
 */

export const UNITES_DEMANDE: Record<string, [string, string]> = {
    kg: ['kg', 'kg'],
    tonne: ['tonne', 'tonnes'],
    sac: ['sac', 'sacs'],
    caisse: ['caisse', 'caisses'],
    piece: ['pièce', 'pièces'],
    litre: ['litre', 'litres'],
    regime: ['régime', 'régimes'],
}

export const CONDITIONS_LIVRAISON: Record<string, string> = {
    livre_adresse: 'Livrée à mon adresse',
    entrepot_kivugreen: "Livrée à l'entrepôt KivuGreen de ma ville",
    enlevement: "J'enlève au centre de la coopérative",
}

export const CONDITIONS_PAIEMENT: Record<string, string> = {
    commande: '100 % à la commande',
    livraison: '100 % à la livraison',
    acompte: 'Acompte puis solde à la livraison',
    terme: 'Paiement à terme après livraison',
}

export const MODES_PAIEMENT: Record<string, string> = {
    mobile_money: 'Mobile money',
    virement: 'Virement bancaire',
    especes: 'Espèces',
}

export const DEVISES_DEMANDE = ['CDF', 'USD']
export const VALIDITE_MAX_JOURS = 90
export const MAX_DEMANDES_OUVERTES = 10

export type StatutDemande = 'ouverte' | 'attribuee' | 'annulee' | 'expiree'

export interface DemandeSaisie {
    id_produit: number | null
    produit: string
    description: string | null
    quantite: number
    unite: string
    prix_unitaire: number
    devise: 'CDF' | 'USD'
    id_zone: number | null
    lieu_livraison: string
    adresse_livraison: string | null
    conditions_livraison: string
    date_livraison: string | null
    conditions_paiement: string
    acompte_pct: number | null
    delai_paiement_jours: number | null
    modes_paiement: string[]
    date_limite: Date
}

const propre = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const nombre = (v: unknown) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Fin de journée à l'heure de l'Est de la RDC (UTC+2). */
const finDeJour = (d: string) => new Date(`${d}T23:59:59+02:00`)
const jourLocal = (now: Date) => new Date(now.getTime() + 2 * 3600 * 1000).toISOString().slice(0, 10)

/**
 * Valide la demande du client. `produitCatalogue` : produit HewAgri choisi
 * (résolu en base par le contrôleur), sinon le client précise le produit.
 */
export function normaliserDemande(body: any, { produitCatalogue, now = new Date() }: { produitCatalogue?: { id: number, produit: string } | null, now?: Date } = {}): { demande?: DemandeSaisie, erreur?: string } {
    const idProduit = body?.id_produit === undefined || body?.id_produit === null || body?.id_produit === '' ? null : Number(body.id_produit)
    if (idProduit !== null && (!produitCatalogue || Number(produitCatalogue.id) !== idProduit)) return { erreur: "Ce produit n'est plus au catalogue : choisissez-en un autre ou précisez « Autre produit »." }
    const produit = produitCatalogue ? produitCatalogue.produit : propre(body?.produit, 160)
    if (produit.length < 2) return { erreur: 'Précisez le produit recherché.' }

    const quantite = Math.round(nombre(body?.quantite) * 100) / 100
    if (!Number.isFinite(quantite) || quantite <= 0 || quantite > 100_000_000) return { erreur: 'Indiquez une quantité valide.' }
    const unite = String(body?.unite ?? '')
    if (!UNITES_DEMANDE[unite]) return { erreur: "Choisissez l'unité de la quantité." }
    const prix_unitaire = Math.round(nombre(body?.prix_unitaire) * 100) / 100
    if (!Number.isFinite(prix_unitaire) || prix_unitaire <= 0 || prix_unitaire > 1_000_000_000) return { erreur: 'Indiquez le prix unitaire que vous proposez.' }
    const devise = String(body?.devise ?? 'CDF').toUpperCase()
    if (!DEVISES_DEMANDE.includes(devise)) return { erreur: 'Devise non prise en charge (CDF ou USD).' }

    const conditions_livraison = String(body?.conditions_livraison ?? '')
    if (!CONDITIONS_LIVRAISON[conditions_livraison]) return { erreur: 'Choisissez les conditions de livraison.' }
    const lieu_livraison = propre(body?.lieu_livraison, 120)
    if (lieu_livraison.length < 2) return { erreur: 'Indiquez la ville de livraison.' }
    const adresse_livraison = propre(body?.adresse_livraison, 255) || null
    if (conditions_livraison === 'livre_adresse' && (!adresse_livraison || adresse_livraison.length < 5)) return { erreur: "Indiquez l'adresse de livraison (quartier, avenue, repère)." }
    const id_zone = Number(body?.id_zone) > 0 ? Number(body.id_zone) : null

    const date_livraison = body?.date_livraison ? String(body.date_livraison) : null
    if (date_livraison && (!DATE.test(date_livraison) || date_livraison < jourLocal(now))) return { erreur: 'La date de livraison souhaitée doit être aujourd’hui ou plus tard.' }

    const conditions_paiement = String(body?.conditions_paiement ?? '')
    if (!CONDITIONS_PAIEMENT[conditions_paiement]) return { erreur: 'Choisissez les conditions de paiement.' }
    let acompte_pct: number | null = null
    let delai_paiement_jours: number | null = null
    if (conditions_paiement === 'acompte') {
        acompte_pct = Math.round(nombre(body?.acompte_pct))
        if (!Number.isInteger(acompte_pct) || acompte_pct < 5 || acompte_pct > 95) return { erreur: "Indiquez le pourcentage d'acompte (entre 5 et 95 %)." }
    }
    if (conditions_paiement === 'terme') {
        delai_paiement_jours = Math.round(nombre(body?.delai_paiement_jours))
        if (!Number.isInteger(delai_paiement_jours) || delai_paiement_jours < 1 || delai_paiement_jours > 180) return { erreur: 'Indiquez le délai de paiement (1 à 180 jours).' }
    }
    const modes = Array.from(new Set((Array.isArray(body?.modes_paiement) ? body.modes_paiement : [body?.modes_paiement]).map(String).filter((m: string) => MODES_PAIEMENT[m])))
    if (!modes.length) return { erreur: 'Choisissez au moins un mode de paiement.' }

    const limite = String(body?.date_limite ?? '')
    if (!DATE.test(limite)) return { erreur: 'Indiquez la date limite de validité de la demande.' }
    const aujourdHui = jourLocal(now)
    const max = jourLocal(new Date(now.getTime() + VALIDITE_MAX_JOURS * 86400000))
    if (limite < aujourdHui) return { erreur: 'La date limite de validité est déjà passée.' }
    if (limite > max) return { erreur: `La demande peut rester ouverte ${VALIDITE_MAX_JOURS} jours au plus.` }
    if (date_livraison && date_livraison < limite) return { erreur: 'La date de livraison souhaitée doit venir après la date limite des offres.' }

    return {
        demande: {
            id_produit: produitCatalogue ? Number(produitCatalogue.id) : null,
            produit, description: propre(body?.description, 500) || null,
            quantite, unite, prix_unitaire, devise: devise as 'CDF' | 'USD',
            id_zone, lieu_livraison, adresse_livraison, conditions_livraison, date_livraison,
            conditions_paiement, acompte_pct, delai_paiement_jours, modes_paiement: modes as string[],
            date_limite: finDeJour(limite),
        },
    }
}

/** Une demande « ouverte » dont la date limite est passée est expirée. */
export function statutEffectif(d: { statut: string, date_limite: Date | string }, now = new Date()): StatutDemande {
    if (d.statut === 'ouverte' && new Date(d.date_limite).getTime() < now.getTime()) return 'expiree'
    return d.statut as StatutDemande
}

/** La coopérative peut encore envoyer, modifier ou retirer une offre. */
export const accepteOffres = (d: { statut: string, date_limite: Date | string }, now = new Date()) => statutEffectif(d, now) === 'ouverte'

export interface OffreSaisie { quantite: number, prix_unitaire: number, delai_livraison_jours: number, message: string | null }

export function normaliserOffre(body: any, demande: { quantite: number | string }): { offre?: OffreSaisie, erreur?: string } {
    const quantite = Math.round(nombre(body?.quantite) * 100) / 100
    if (!Number.isFinite(quantite) || quantite <= 0) return { erreur: 'Indiquez la quantité que vous pouvez fournir.' }
    if (quantite > Number(demande.quantite)) return { erreur: 'Vous ne pouvez pas proposer plus que la quantité demandée.' }
    const prix_unitaire = Math.round(nombre(body?.prix_unitaire) * 100) / 100
    if (!Number.isFinite(prix_unitaire) || prix_unitaire <= 0 || prix_unitaire > 1_000_000_000) return { erreur: 'Indiquez votre prix unitaire.' }
    const delai = Math.round(nombre(body?.delai_livraison_jours))
    if (!Number.isInteger(delai) || delai < 1 || delai > 365) return { erreur: 'Indiquez le délai de livraison (1 à 365 jours).' }
    return { offre: { quantite, prix_unitaire, delai_livraison_jours: delai, message: propre(body?.message, 500) || null } }
}

const fmt = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/[\u00a0\u202f]/g, ' ')
const dateCourte = (d: Date | string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Lubumbashi' })

/** « 5 tonnes » */
export function quantiteTexte(q: number | string, unite: string): string {
    const n = Number(q), u = UNITES_DEMANDE[unite] || [unite, unite]
    return `${fmt(n)} ${n > 1 ? u[1] : u[0]}`
}

/** « 5 tonnes de Maïs grain blanc à 1 200 CDF/tonne » */
export function resumeDemande(d: { quantite: number | string, unite: string, produit: string, prix_unitaire: number | string, devise: string }): string {
    const u = UNITES_DEMANDE[d.unite]?.[0] || d.unite
    return `${quantiteTexte(d.quantite, d.unite)} de ${d.produit} à ${fmt(Number(d.prix_unitaire))} ${d.devise}/${u}`
}

/** Référence lisible : DA-2612-00042 (année + mois + numéro). */
export function referenceDemande(id: number, date = new Date()): string {
    const aamm = `${String(date.getUTCFullYear()).slice(2)}${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    return `DA-${aamm}-${String(id).padStart(5, '0')}`
}

export function messageNouvelleDemande(d: { reference: string, quantite: number | string, unite: string, produit: string, prix_unitaire: number | string, devise: string, lieu_livraison: string, date_limite: Date | string, conditions_paiement: string }): string {
    return `HewAgri - Nouvelle demande d'achat ${d.reference} : ${resumeDemande(d)}, livraison ${d.lieu_livraison}, paiement ${CONDITIONS_PAIEMENT[d.conditions_paiement]?.toLowerCase() || ''}. Offres jusqu'au ${dateCourte(d.date_limite)}. Répondez dans votre POS > Demandes d'achat.`
}

export function messageNouvelleOffre({ reference, cooperative, quantite, unite, prix_unitaire, devise, delai_livraison_jours }: { reference: string, cooperative: string, quantite: number | string, unite: string, prix_unitaire: number | string, devise: string, delai_livraison_jours: number }): string {
    return `HewAgri - ${cooperative} répond à votre demande ${reference} : ${quantiteTexte(quantite, unite)} à ${fmt(Number(prix_unitaire))} ${devise}/${UNITES_DEMANDE[unite]?.[0] || unite}, livraison sous ${delai_livraison_jours} jour${delai_livraison_jours > 1 ? 's' : ''}. Comparez les offres sur kivugreen.cd/demandes-achat.`
}

export function messageOffreRetenue({ reference, client, telephone, produit }: { reference: string, client: string, telephone: string | null, produit: string }): string {
    return `HewAgri - Bonne nouvelle : votre offre pour ${produit} (demande ${reference}) a été retenue par ${client}${telephone ? `, joignable au ${telephone}` : ''}. Contactez-le pour organiser la livraison et le paiement.`
}
