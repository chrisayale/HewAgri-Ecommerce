/**
 * Tableau de bord de pilotage de l'admin plateforme : calcul pur à partir de
 * lignes brutes (lues par controller.statistics.ts pilotage). Montants en CDF
 * (USD converti au taux de la configuration). Une commande = une transaction
 * (plusieurs lignes produit). Payée = état 2, 3 ou 4 (enum.statecommande.ts).
 */

export interface LigneCommande { transaction: string | null, state: number | string | null, prix_total: number | string | null, currency?: string | null, id_produit?: number | null, id_cooperative?: number | null, createdby?: number | null, createdAt: Date | string }
export interface EntreePilotage {
    maintenant: Date
    taux: number
    commandes: LigneCommande[]
    produits: { id: number, produit: string }[]
    cooperatives: { id: number, cooperative: string, sigle?: string | null, statut?: string | null, isformel?: number | boolean | null, createdAt: Date | string }[]
    clients: { createdAt: Date | string }[]
    utilisateurs: number
    membres: { createdAt: Date | string }[]
    apports: { qte: number | string | null, unite?: string | null, createdAt: Date | string }[]
    credits: { status?: number | string | null, statut_remboursement?: string | null, montant?: number | string | null, currency?: string | null }[]
    transporteurs: { statut?: string | null }[]
    /** Demandes « Devenir annonceur » en attente. */
    annonceurs_a_valider?: number
    /** Demandes « Devenir semencier » en attente. */
    semenciers_a_valider?: number
    /** Experts et traitements proposés pour HewAgri AI. */
    fiches_ia_a_valider?: number
    preparations_a_valider: number
    messages_nouveaux: number
    demandes_ouvertes: number
    abonnes_newsletter: number
}

export const ETATS_COMMANDE: Record<number, string> = { 0: 'Non payées', 1: 'Annulées', 2: 'En livraison', 3: 'Payées, à livrer', 4: 'Livrées' }
const PAYEES = new Set([2, 3, 4])
const JOUR = 24 * 3600 * 1000
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const date = (v: Date | string) => (v instanceof Date ? v : new Date(v))
const cleMois = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`

/** Montant d'une ligne en CDF (USD x taux). */
export const enCdf = (montant: unknown, devise: unknown, taux: number) =>
    String(devise || 'CDF').toUpperCase() === 'USD' ? n(montant) * (taux > 0 ? taux : 0) : n(montant)

/** Les 12 derniers mois (le mois courant en dernier). */
export function douzeMois(maintenant: Date) {
    const mois: { mois: string, libelle: string }[] = []
    for (let i = 11; i >= 0; i--) {
        const d = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() - i, 1))
        mois.push({ mois: cleMois(d), libelle: `${MOIS_COURTS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` })
    }
    return mois
}

/** Variation en % entre deux périodes (null si la période précédente est vide). */
export const variation = (actuel: number, precedent: number) => (precedent > 0 ? Math.round(((actuel - precedent) / precedent) * 100) : null)

export function calculerPilotage(e: EntreePilotage) {
    const t = e.maintenant.getTime()
    const dans = (v: Date | string, deb: number, fin: number) => { const x = date(v).getTime(); return x >= t - deb * JOUR && x < t - fin * JOUR }

    // Commandes regroupées par transaction.
    const parTransaction = new Map<string, { state: number, cdf: number, createdAt: Date, client: number | null }>()
    const ventesProduit = new Map<number, { cdf: number, tx: Set<string> }>()
    const ventesCoop = new Map<number, { cdf: number, tx: Set<string> }>()
    e.commandes.forEach((l, i) => {
        const tx = String(l.transaction || `ligne-${i}`)
        const cdf = enCdf(l.prix_total, l.currency, e.taux)
        const etat = n(l.state)
        const c = parTransaction.get(tx) || { state: etat, cdf: 0, createdAt: date(l.createdAt), client: l.createdby ?? null }
        c.cdf += cdf; c.state = Math.max(c.state, etat)
        parTransaction.set(tx, c)
        if (PAYEES.has(etat)) {
            for (const [m, id] of [[ventesProduit, l.id_produit], [ventesCoop, l.id_cooperative]] as const) {
                if (!id) continue
                const v = m.get(Number(id)) || { cdf: 0, tx: new Set<string>() }
                v.cdf += cdf; v.tx.add(tx); m.set(Number(id), v)
            }
        }
    })
    const transactions = [...parTransaction.values()]
    const payees = transactions.filter((c) => PAYEES.has(c.state))
    const ca = (l: typeof transactions) => Math.round(l.reduce((s, c) => s + c.cdf, 0))
    const payees30 = payees.filter((c) => dans(c.createdAt, 30, 0))
    const payeesPrec = payees.filter((c) => dans(c.createdAt, 60, 30))

    // Séries mensuelles.
    const mois = douzeMois(e.maintenant)
    const serie = new Map(mois.map((m) => [m.mois, { ...m, ventes_cdf: 0, commandes: 0, clients: 0, cooperatives: 0, membres: 0, apports: 0 }]))
    const ajouter = (d: Date | string, champ: 'ventes_cdf' | 'commandes' | 'clients' | 'cooperatives' | 'membres' | 'apports', v = 1) => {
        const s = serie.get(cleMois(date(d))); if (s) s[champ] += v
    }
    for (const c of payees) { ajouter(c.createdAt, 'ventes_cdf', c.cdf); ajouter(c.createdAt, 'commandes') }
    for (const c of e.clients) ajouter(c.createdAt, 'clients')
    for (const c of e.cooperatives) ajouter(c.createdAt, 'cooperatives')
    for (const m of e.membres) ajouter(m.createdAt, 'membres')
    for (const a of e.apports) if (n(a.qte) > 0) ajouter(a.createdAt, 'apports')

    const kg = e.apports.reduce((s, a) => {
        const u = String(a.unite || '').toLowerCase()
        return s + (/^kg|kilo/.test(u) ? n(a.qte) : /^t(onne)?s?$/.test(u) ? n(a.qte) * 1000 : 0)
    }, 0)

    const nomProduit = new Map(e.produits.map((p) => [Number(p.id), p.produit]))
    const nomCoop = new Map(e.cooperatives.map((c) => [Number(c.id), c.sigle || c.cooperative]))
    const top = (m: Map<number, { cdf: number, tx: Set<string> }>, nom: Map<number, string>) =>
        [...m.entries()].map(([id, v]) => ({ id, nom: String(nom.get(id) || `#${id}`).trim(), ventes_cdf: Math.round(v.cdf), commandes: v.tx.size }))
            .sort((a, b) => b.ventes_cdf - a.ventes_cdf).slice(0, 6)

    const statutCoop = (s?: string | null) => s || 'active'
    const coopsActives = e.cooperatives.filter((c) => statutCoop(c.statut) === 'active')
    const credits = {
        total: e.credits.length,
        en_attente: e.credits.filter((c) => n(c.status) === 0).length,
        en_examen: e.credits.filter((c) => n(c.status) === 2).length,
        valides: e.credits.filter((c) => n(c.status) === 1).length,
        rejetes: e.credits.filter((c) => n(c.status) === 3).length,
        montant_valide_cdf: Math.round(e.credits.filter((c) => n(c.status) === 1).reduce((s, c) => s + enCdf(c.montant, c.currency, e.taux), 0)),
        soldes: e.credits.filter((c) => c.statut_remboursement === 'solde').length,
        en_defaut: e.credits.filter((c) => c.statut_remboursement === 'defaut').length,
    }
    const transporteurs = {
        actifs: e.transporteurs.filter((x) => x.statut === 'active').length,
        en_attente: e.transporteurs.filter((x) => x.statut === 'en_attente').length,
    }
    const coopsEnAttente = e.cooperatives.filter((c) => statutCoop(c.statut) === 'en_attente').length
    const aLivrer = transactions.filter((c) => c.state === 3).length

    const a_traiter = [
        { code: 'cooperatives', libelle: 'Coopératives à valider', nombre: coopsEnAttente, lien: '/cooperative' },
        { code: 'livraisons', libelle: 'Commandes payées à livrer', nombre: aLivrer, lien: '/commande/commandetraiter' },
        { code: 'preparations', libelle: 'Préparations à valider', nombre: e.preparations_a_valider, lien: '/preparationscommande' },
        { code: 'credits', libelle: 'Demandes de crédit en attente', nombre: credits.en_attente + credits.en_examen, lien: '/credit' },
        { code: 'transporteurs', libelle: 'Transporteurs à valider', nombre: transporteurs.en_attente, lien: '/transporteurs' },
        { code: 'annonceurs', libelle: 'Annonceurs à valider', nombre: e.annonceurs_a_valider || 0, lien: '/annonces' },
        { code: 'semenciers', libelle: 'Semenciers à valider', nombre: e.semenciers_a_valider || 0, lien: '/semences' },
        { code: 'hewagriai', libelle: 'Fiches HewAgri AI à valider', nombre: e.fiches_ia_a_valider || 0, lien: '/hewagri-ai' },
        { code: 'messages', libelle: 'Messages de contact non lus', nombre: e.messages_nouveaux, lien: '/parameters/messages' },
    ]

    return {
        genere_le: e.maintenant.toISOString(),
        taux: e.taux,
        kpis: {
            ventes_cdf: ca(payees),
            ventes_30j_cdf: ca(payees30),
            ventes_30j_variation: variation(ca(payees30), ca(payeesPrec)),
            commandes_payees: payees.length,
            commandes_30j: payees30.length,
            commandes_30j_variation: variation(payees30.length, payeesPrec.length),
            panier_moyen_cdf: payees.length ? Math.round(ca(payees) / payees.length) : 0,
            commandes_total: transactions.length,
            taux_paiement: transactions.length ? Math.round((payees.length / transactions.length) * 100) : null,
            clients: e.clients.length,
            clients_30j: e.clients.filter((c) => dans(c.createdAt, 30, 0)).length,
            clients_acheteurs: new Set(payees.map((c) => c.client).filter(Boolean)).size,
            utilisateurs: e.utilisateurs,
            cooperatives_actives: coopsActives.length,
            cooperatives_total: e.cooperatives.length,
            cooperatives_formelles: coopsActives.filter((c) => Number(c.isformel) === 1 || c.isformel === true).length,
            membres: e.membres.length,
            membres_30j: e.membres.filter((m) => dans(m.createdAt, 30, 0)).length,
            production_kg: Math.round(kg),
            apports: e.apports.filter((a) => n(a.qte) > 0).length,
            produits_catalogue: e.produits.length,
            demandes_achat_ouvertes: e.demandes_ouvertes,
            abonnes_newsletter: e.abonnes_newsletter,
        },
        mensuel: [...serie.values()].map((s) => ({ ...s, ventes_cdf: Math.round(s.ventes_cdf) })),
        commandes_par_etat: Object.entries(ETATS_COMMANDE).map(([code, libelle]) => ({ code: Number(code), libelle, nombre: transactions.filter((c) => c.state === Number(code)).length })),
        top_produits: top(ventesProduit, nomProduit),
        top_cooperatives: top(ventesCoop, nomCoop),
        a_traiter,
        credits,
        transporteurs,
    }
}
