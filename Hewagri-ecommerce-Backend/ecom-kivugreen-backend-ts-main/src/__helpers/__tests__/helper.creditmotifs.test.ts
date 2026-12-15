import { normaliserMotifsGaranties, projeterDemandeDossier, MOTIFS_CREDIT, GARANTIES_CREDIT } from '../helper.creditmotifs'

describe('normaliserMotifsGaranties', () => {
    it('accepte un ancien client avec motif texte seul', () => {
        const d = normaliserMotifsGaranties({ motif: 'achat engrais' })
        expect(d.valide).toBe(true)
        expect(d.motif_texte).toBe('achat engrais')
        expect(d.a_garantie).toBeNull()
    })
    it('refuse sans motif du tout', () => {
        expect(normaliserMotifsGaranties({}).valide).toBe(false)
    })
    it('construit le motif lisible depuis plusieurs codes + autre', () => {
        const d = normaliserMotifsGaranties({ motifs: ['semences', 'engrais', 'autre'], motif_autre: 'Achat de ruches', a_garantie: false })
        expect(d.valide).toBe(true)
        expect(d.motif_texte).toBe('Semences et plants, Engrais et amendements, Achat de ruches')
        expect(d.garanties).toEqual([])
    })
    it('exige la précision de « autre »', () => {
        expect(normaliserMotifsGaranties({ motifs: ['autre'], a_garantie: false }).valide).toBe(false)
    })
    it('refuse un code de motif inconnu et une liste vide', () => {
        expect(normaliserMotifsGaranties({ motifs: ['xx'], a_garantie: false }).valide).toBe(false)
        expect(normaliserMotifsGaranties({ motifs: [], a_garantie: false }).valide).toBe(false)
    })
    it('exige la réponse oui/non sur la garantie', () => {
        const d = normaliserMotifsGaranties({ motifs: ['semences'] })
        expect(d.valide).toBe(false)
        expect(d.motif_rejet).toMatch(/garantie/)
    })
    it('exige au moins une garantie si oui, et la précision de « autre »', () => {
        expect(normaliserMotifsGaranties({ motifs: ['semences'], a_garantie: true, garanties: [] }).valide).toBe(false)
        expect(normaliserMotifsGaranties({ motifs: ['semences'], a_garantie: true, garanties: [{ code: 'autre' }] }).valide).toBe(false)
    })
    it('normalise plusieurs garanties avec valeur estimée, sans doublon', () => {
        const d = normaliserMotifsGaranties({
            motifs: ['semences'], a_garantie: 'true',
            garanties: [{ code: 'epargne_bloquee', valeur_cdf: '300000' }, { code: 'epargne_bloquee' }, 'caution_cooperative', { code: 'autre', libelle: 'Moto' }],
        })
        expect(d.valide).toBe(true)
        expect(d.garanties).toEqual([
            { code: 'epargne_bloquee', libelle: 'Épargne bloquée / dépôt de garantie', valeur_cdf: 300000 },
            { code: 'caution_cooperative', libelle: 'Caution de la coopérative', valeur_cdf: null },
            { code: 'autre', libelle: 'Moto', valeur_cdf: null },
        ])
    })
    it('refuse une valeur estimée négative et une garantie inconnue', () => {
        expect(normaliserMotifsGaranties({ motifs: ['semences'], a_garantie: true, garanties: [{ code: 'betail', valeur_cdf: -5 }] }).valide).toBe(false)
        expect(normaliserMotifsGaranties({ motifs: ['semences'], a_garantie: true, garanties: ['zz'] }).valide).toBe(false)
    })
    it('ignore les garanties envoyées quand la réponse est non', () => {
        const d = normaliserMotifsGaranties({ motifs: ['semences'], a_garantie: false, garanties: ['betail'] })
        expect(d.garanties).toEqual([])
    })
    it('a des codes uniques dans les référentiels', () => {
        for (const ref of [MOTIFS_CREDIT, GARANTIES_CREDIT]) expect(new Set(ref.map(r => r.code)).size).toBe(ref.length)
    })
})

describe('projeterDemandeDossier', () => {
    it('projette objet, durée, montant CDF et garanties à vérifier', () => {
        const r = projeterDemandeDossier({ motif: 'Semences et plants', periode_remboursement: 8, montant: 2240000, currency: 'CDF', a_garantie: true, garanties: JSON.stringify([{ libelle: 'Épargne bloquée', valeur_cdf: 300000 }]) })
        expect(r.demande).toEqual({ objet: 'Semences et plants', duree_mois: 8, montant_cdf: 2240000 })
        expect(r.garanties).toEqual([{ libelle: 'Épargne bloquée', valeur_cdf: 300000, statut: 'Déclarée par le demandeur, valeur estimée à vérifier' }])
    })
    it('convertit USD avec le taux, et laisse le montant vide sans taux', () => {
        expect(projeterDemandeDossier({ montant: 100, currency: 'USD' }, 2800).demande.montant_cdf).toBe(280000)
        expect(projeterDemandeDossier({ montant: 100, currency: 'USD' }).demande.montant_cdf).toBeUndefined()
    })
    it('garanties vides si non, undefined si jamais demandé', () => {
        expect(projeterDemandeDossier({ a_garantie: false }).garanties).toEqual([])
        expect(projeterDemandeDossier({ a_garantie: null }).garanties).toBeUndefined()
    })
})
