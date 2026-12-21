import { calculerPilotage, douzeMois, enCdf, variation } from '../helper.pilotage'

const M = new Date('2026-12-21T12:00:00Z')
const jours = (n: number) => new Date(M.getTime() - n * 86400000)
const vide = {
    maintenant: M, taux: 2800, commandes: [], produits: [], cooperatives: [], clients: [], utilisateurs: 0, membres: [], apports: [],
    credits: [], transporteurs: [], preparations_a_valider: 0, messages_nouveaux: 0, demandes_ouvertes: 0, abonnes_newsletter: 0,
}

it('enCdf convertit USD au taux, variation renvoie null sans période précédente', () => {
    expect(enCdf(10, 'usd', 2800)).toBe(28000)
    expect(enCdf('500', 'CDF', 2800)).toBe(500)
    expect(variation(150, 100)).toBe(50)
    expect(variation(5, 0)).toBeNull()
})

it('douzeMois finit par le mois courant', () => {
    const m = douzeMois(M)
    expect(m).toHaveLength(12)
    expect(m[11]).toEqual({ mois: '2026-12', libelle: 'déc. 26' })
    expect(m[0].mois).toBe('2026-01')
})

it('une commande = une transaction ; ventes = commandes payées (états 2, 3, 4), en CDF', () => {
    const r = calculerPilotage({
        ...vide,
        produits: [{ id: 1, produit: 'Café' }, { id: 2, produit: 'Maïs' }],
        cooperatives: [{ id: 5, cooperative: 'Coop A', sigle: 'CA', statut: 'active', createdAt: jours(100) }, { id: 6, cooperative: 'Coop B', statut: 'en_attente', createdAt: jours(3) }],
        commandes: [
            { transaction: 'T1', state: 4, prix_total: 10, currency: 'USD', id_produit: 1, id_cooperative: 5, createdby: 9, createdAt: jours(5) },
            { transaction: 'T1', state: 4, prix_total: 2000, currency: 'CDF', id_produit: 2, id_cooperative: 5, createdby: 9, createdAt: jours(5) },
            { transaction: 'T2', state: 3, prix_total: 5000, currency: 'CDF', id_produit: 2, id_cooperative: 5, createdby: 8, createdAt: jours(40) },
            { transaction: 'T3', state: 0, prix_total: 99999, currency: 'CDF', id_produit: 1, id_cooperative: 5, createdby: 7, createdAt: jours(1) },
        ],
    })
    expect(r.kpis).toMatchObject({ ventes_cdf: 35000, ventes_30j_cdf: 30000, commandes_payees: 2, commandes_total: 3, panier_moyen_cdf: 17500, taux_paiement: 67, clients_acheteurs: 2, cooperatives_actives: 1 })
    expect(r.kpis.ventes_30j_variation).toBe(500) // 30 000 vs 5 000
    expect(r.top_produits[0]).toMatchObject({ nom: 'Café', ventes_cdf: 28000, commandes: 1 })
    expect(r.top_cooperatives[0]).toMatchObject({ nom: 'CA', ventes_cdf: 35000, commandes: 2 })
    expect(r.commandes_par_etat.find((e) => e.code === 3)!.nombre).toBe(1)
    expect(r.a_traiter.find((a) => a.code === 'cooperatives')!.nombre).toBe(1)
    expect(r.a_traiter.find((a) => a.code === 'livraisons')!.nombre).toBe(1)
    expect(r.mensuel[11]).toMatchObject({ ventes_cdf: 30000, commandes: 1, cooperatives: 1 })
})

it('production en kg : tonnes converties, sacs exclus du total', () => {
    const r = calculerPilotage({ ...vide, apports: [
        { qte: 500, unite: 'kg', createdAt: jours(2) }, { qte: 2, unite: 'tonne', createdAt: jours(2) }, { qte: 10, unite: 'sac', createdAt: jours(2) }, { qte: 0, unite: 'kg', createdAt: jours(2) },
    ] })
    expect(r.kpis.production_kg).toBe(2500)
    expect(r.kpis.apports).toBe(3)
})

it('sans données : aucun plantage, taux de paiement null', () => {
    const r = calculerPilotage(vide)
    expect(r.kpis.taux_paiement).toBeNull()
    expect(r.top_produits).toEqual([])
    expect(r.mensuel.every((m) => m.ventes_cdf === 0)).toBe(true)
})
