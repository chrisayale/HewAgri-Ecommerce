/**
 * Vitrine publique d'une coopérative (page e-commerce /cooperatives/:id) :
 * production enregistrée sur HewAgri, ventes livrées, moyens de paiement
 * déclarés (oui / non, jamais les numéros) et réputation calculée sur des
 * faits vérifiables. Calcul pur - les données sont lues par
 * controller.cooperatives.ts vitrine().
 *
 * Réputation (sur 5) : moyenne pondérée des critères DISPONIBLES seulement,
 * ramenée sur 5. Un critère sans donnée n'est ni bonus ni malus.
 *   - fiabilité des commandes (40) : acceptées / (acceptées + refusées), moins les pénalités de retard ;
 *   - qualité à la réception (30) : contrôles conformes / contrôles terminés ;
 *   - remboursement des crédits (15) : soldés / (soldés + en défaut) ;
 *   - sérieux administratif (15) : indice de formalisation.
 * Moins de 3 faits (commandes + contrôles + crédits clos) : « Nouvelle sur HewAgri », pas de note.
 */

export interface LigneProduction { produit: string, unite: string | null, qte: number | string | null, date?: Date | string | null }
export interface LigneVente { transaction: string | null, qte: number | string | null, state: number | string | null, prix_total?: number | string | null, currency?: string | null, createdby?: number | null }
export interface FaitsReputation {
    preparations: { etape: string, penalite_appliquee?: boolean | number | null }[]
    controles: { statut_conformite: string }[]
    credits: { statut_remboursement: string | null }[]
    formalisation: number | null
}

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0 }
const arrondi = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d

/** Quantités apportées par les membres, par produit et unité (les plus produits d'abord). */
export function agregerProduction(lignes: LigneProduction[]) {
    const parProduit = new Map<string, { produit: string, unite: string | null, quantite: number, apports: number }>()
    let premier: number | null = null
    for (const l of lignes) {
        const q = n(l.qte)
        if (!q) continue
        const cle = `${l.produit}|${l.unite || ''}`
        const p = parProduit.get(cle) || { produit: l.produit, unite: l.unite, quantite: 0, apports: 0 }
        p.quantite += q; p.apports += 1
        parProduit.set(cle, p)
        const t = l.date ? new Date(l.date).getTime() : NaN
        if (Number.isFinite(t) && (premier === null || t < premier)) premier = t
    }
    const produits = [...parProduit.values()].sort((a, b) => b.apports - a.apports || b.quantite - a.quantite)
    // Total en kg seulement quand les unités le permettent (kg, tonne) : jamais d'addition kg + sacs.
    const kg = produits.reduce((s, p) => s + (/^kg|kilo/i.test(p.unite || '') ? p.quantite : /^t(onne)?s?$/i.test(p.unite || '') ? p.quantite * 1000 : 0), 0)
    return {
        apports: produits.reduce((s, p) => s + p.apports, 0),
        produits: produits.map((p) => ({ ...p, quantite: arrondi(p.quantite, 2) })),
        total_kg: kg ? arrondi(kg, 0) : null,
        depuis: premier ? new Date(premier).toISOString() : null,
    }
}

/** Commandes livrées par la coopérative (state 4) : nombre de commandes, de clients et quantités. */
export function agregerVentes(lignes: LigneVente[]) {
    const livrees = lignes.filter((l) => Number(l.state) === 4)
    const transactions = new Set(livrees.map((l) => l.transaction).filter(Boolean))
    const clients = new Set(livrees.map((l) => l.createdby).filter(Boolean))
    return {
        commandes_livrees: transactions.size,
        clients_servis: clients.size,
        quantite_vendue: arrondi(livrees.reduce((s, l) => s + n(l.qte), 0), 2),
    }
}

export function calculerReputation(f: FaitsReputation) {
    const acceptees = f.preparations.filter((p) => p.etape !== 'refusee' && p.etape !== 'nouvelle').length
    const refusees = f.preparations.filter((p) => p.etape === 'refusee').length
    const penalites = f.preparations.filter((p) => p.penalite_appliquee === true || Number(p.penalite_appliquee) === 1).length
    const conformes = f.controles.filter((c) => c.statut_conformite === 'conforme').length
    const nonConformes = f.controles.filter((c) => c.statut_conformite === 'non_conforme').length
    const soldes = f.credits.filter((c) => c.statut_remboursement === 'solde').length
    const defauts = f.credits.filter((c) => c.statut_remboursement === 'defaut').length

    const criteres: { code: string, libelle: string, poids: number, score: number | null, detail: string }[] = []
    const traitees = acceptees + refusees
    criteres.push({
        code: 'commandes', libelle: 'Fiabilité des commandes', poids: 40,
        score: traitees ? Math.max(0, acceptees / traitees - (acceptees ? penalites / acceptees : 0) * 0.5) * 100 : null,
        detail: traitees ? `${acceptees} acceptée${acceptees > 1 ? 's' : ''} sur ${traitees}${penalites ? `, ${penalites} en retard` : ''}` : 'Aucune commande traitée',
    })
    const controles = conformes + nonConformes
    criteres.push({
        code: 'qualite', libelle: 'Qualité à la réception', poids: 30,
        score: controles ? (conformes / controles) * 100 : null,
        detail: controles ? `${conformes} contrôle${conformes > 1 ? 's' : ''} conforme${conformes > 1 ? 's' : ''} sur ${controles}` : 'Aucun contrôle qualité',
    })
    const clos = soldes + defauts
    criteres.push({
        code: 'credits', libelle: 'Remboursement des crédits', poids: 15,
        score: clos ? (soldes / clos) * 100 : null,
        detail: clos ? `${soldes} crédit${soldes > 1 ? 's' : ''} soldé${soldes > 1 ? 's' : ''} sur ${clos}` : 'Aucun crédit remboursé',
    })
    criteres.push({
        code: 'formalisation', libelle: 'Sérieux administratif', poids: 15,
        score: f.formalisation === null ? null : Math.max(0, Math.min(100, f.formalisation)),
        detail: f.formalisation === null ? 'Non évalué' : `Formalisation ${Math.round(f.formalisation)} %`,
    })

    const faits = traitees + controles + clos
    const notes = criteres.filter((c) => c.score !== null)
    const poids = notes.reduce((s, c) => s + c.poids, 0)
    const sur100 = poids ? notes.reduce((s, c) => s + (c.score as number) * c.poids, 0) / poids : null
    const nouvelle = faits < 3
    return {
        note: nouvelle || sur100 === null ? null : arrondi((sur100 / 100) * 5, 1),
        nouvelle,
        faits,
        mention: nouvelle ? 'Nouvelle sur HewAgri' : sur100! >= 85 ? 'Excellente réputation' : sur100! >= 70 ? 'Très bonne réputation' : sur100! >= 50 ? 'Réputation correcte' : 'Réputation à améliorer',
        criteres: criteres.map((c) => ({ ...c, score: c.score === null ? null : Math.round(c.score) })),
    }
}
