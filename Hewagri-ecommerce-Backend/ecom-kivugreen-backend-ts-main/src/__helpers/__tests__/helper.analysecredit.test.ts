import { resumerLivraisons, enCDF, moisEcoules, comportementRemboursement, syntheseDecision, classeScore, confianceDossier, echeancier, risquesDossier, periodeSaison } from '../helper.analysecredit'

const maintenant = new Date('2026-12-15T12:00:00Z')

describe('résumé des livraisons', () => {
    const lignes = [
        { date: '2024-02-10', quantite: 100, produit: 'Maïs', unite: 'kg', prix_indicatif_cdf: 1000 },
        { date: '2024-03-10', quantite: 50, produit: 'Haricot', unite: 'kg', montant_cdf: 90000 },
        { date: '2024-07-05', quantite: 200, produit: 'Maïs', unite: 'kg', prix_indicatif_cdf: 1000 },
        { date: '2024-09-01', quantite: 60, produit: 'Maïs', unite: 'kg' },
    ]
    const r = resumerLivraisons(lignes, { maintenant })

    test('volumes, dates et régularité', () => {
        expect(r.nombre).toBe(4)
        expect(r.quantite_totale).toBe(410)
        expect(r.premiere).toBe('2024-02-10')
        expect(r.derniere).toBe('2024-09-01')
        expect(r.saisons_actives).toBe(3)
        expect(r.jours_depuis_derniere).toBeGreaterThan(800)
    })
    test('valeur réelle séparée de la valeur indicative', () => {
        expect(r.valeur_reelle_cdf).toBe(90000)
        expect(r.lignes_avec_prix).toBe(1)
        expect(r.lignes_valorisees_indicatif).toBe(2)
        expect(r.valeur_indicative_cdf).toBe(90000 + 100000 + 200000)
    })
    test('par produit trié par quantité, ligne sans prix comptée en volume seulement', () => {
        expect(r.par_produit[0]).toEqual({ produit: 'Maïs', unite: 'kg', nombre: 3, quantite: 360, valeur_cdf: 300000 })
    })
    test('saisons et tendance', () => {
        // Ordre chronologique : B (févr.-juin) puis C (juil.-août) puis A (sept.-janv.).
        expect(r.par_saison.map((s) => s.saison)).toEqual(['Saison B 2024', 'Saison C 2024', 'Saison A 2024'])
        expect(r.par_saison.map((s) => s.quantite)).toEqual([150, 200, 60])
        expect(r.tendance_pct).toBe(-70)
    })
    test('pas de tendance si la saison précédente est quasi vide', () => {
        const v = resumerLivraisons([{ date: '2024-03-01', quantite: 2 }, { date: '2024-07-01', quantite: 500 }, { date: '2024-10-01', quantite: 450 }, { date: '2025-03-01', quantite: 1 }, { date: '2025-07-01', quantite: 600 }], { maintenant })
        expect(v.tendance_pct).toBeNull()
    })
    test('aucune livraison', () => {
        const v = resumerLivraisons([], { maintenant })
        expect(v).toMatchObject({ nombre: 0, valeur_indicative_cdf: null, jours_depuis_derniere: null, tendance_pct: null, revenu_annuel_indicatif_cdf: null })
    })
})

describe('conversions et ancienneté', () => {
    test('USD converti au taux, CDF inchangé, taux absent = null', () => {
        expect(enCDF(100, 'USD', 2800)).toBe(280000)
        expect(enCDF(5000, 'CDF', 2800)).toBe(5000)
        expect(enCDF(100, 'USD', null)).toBeNull()
    })
    test('mois écoulés', () => {
        expect(moisEcoules('2024-12-01', maintenant)).toBe(24)
        expect(moisEcoules(null, maintenant)).toBeNull()
    })
})

describe('comportement de remboursement', () => {
    test('soldés, défauts, encours en CDF', () => {
        const r = comportementRemboursement([
            { status: 1, statut_remboursement: 'solde', retard_max_jours: 10 },
            { status: 1, statut_remboursement: 'defaut', retard_max_jours: 90 },
            { status: 1, statut_remboursement: 'en_cours', montant: 100, currency: 'USD' },
            { status: 3 },
        ], 2800)
        expect(r).toMatchObject({ demandes: 4, accordes: 3, rejetes: 1, soldes: 1, defauts: 1, en_cours: 1, encours_cdf: 280000, retard_max_jours: 90, taux_remboursement_pct: 50 })
    })
})

describe('synthèse de décision', () => {
    const sansHistorique = comportementRemboursement([])
    test('membre régulier, DSCR solide : favorable', () => {
        const s = syntheseDecision({ type: 'membre', montant_cdf: 100000, periode_mois: 10, dscr_reel: 2, revenu_annuel_indicatif_cdf: 1000000, jours_depuis_derniere_livraison: 30, saisons_actives: 4, depenses_declarees: 3, anciennete_mois: 30, kyc_verifie: true, cotisation_a_jour: true, couverture_garanties_pct: 100, remboursement: comportementRemboursement([{ status: 1, statut_remboursement: 'solde' }]) })
        expect(s.recommandation).toBe('favorable')
        expect(s.dscr_source).toBe('reel')
        expect(s.ratio_montant_revenu_pct).toBe(10)
        expect(s.echeance_mensuelle_cdf).toBe(10000)
        expect(s.points_attention).toEqual([])
    })
    test('défaut passé : toujours défavorable', () => {
        const s = syntheseDecision({ type: 'membre', montant_cdf: 1000, periode_mois: 6, dscr_reel: 3, remboursement: comportementRemboursement([{ status: 1, statut_remboursement: 'defaut' }]), kyc_verifie: true })
        expect(s.recommandation).toBe('defavorable')
    })
    test('DSCR indicatif signalé comme estimation', () => {
        const s = syntheseDecision({ type: 'membre', montant_cdf: 100000, periode_mois: 6, dscr_reel: 0, dscr_indicatif: 1.2, remboursement: sansHistorique })
        expect(s.dscr_source).toBe('indicatif')
        expect(s.points_attention.join(' ')).toMatch(/estimés/)
        expect(s.donnees_manquantes.join(' ')).toMatch(/premier crédit/)
    })
    test('aucune donnée de revenu : DSCR non calculable', () => {
        const s = syntheseDecision({ type: 'membre', montant_cdf: 100000, periode_mois: 6, remboursement: sansHistorique })
        expect(s.dscr_retenu).toBeNull()
        expect(s.donnees_manquantes.join(' ')).toMatch(/DSCR non calculable/)
        expect(s.points_attention.join(' ')).toMatch(/Aucune livraison/)
    })
    test('coopérative informelle avec peu de membres', () => {
        const s = syntheseDecision({ type: 'cooperative', montant_cdf: 100000, periode_mois: 12, dscr_reel: 1.6, formelle: false, membres_actifs: 8, remboursement: sansHistorique })
        expect(s.points_attention.join(' ')).toMatch(/informelle/)
        expect(s.points_attention.join(' ')).toMatch(/8 membre/)
    })
})

describe('score détaillé, échéancier, risques', () => {
    const base = { type: 'membre' as const, montant_cdf: 100000, periode_mois: 6, remboursement: comportementRemboursement([]) }

    it('le score est la somme des 6 critères pondérés (30/25/15/10/10/10)', () => {
        const s = syntheseDecision({ ...base, dscr_reel: 2, saisons_actives: 3, jours_depuis_derniere_livraison: 20, kyc_verifie: true, kyc_completion_pct: 100, consentement: true, cotisation_a_jour: true, anciennete_mois: 36, couverture_garanties_pct: 120 })
        expect(s.detail_score.map((c) => c.max)).toEqual([30, 25, 15, 10, 10, 10])
        expect(s.score).toBe(s.detail_score.reduce((t, c) => t + c.points, 0))
        expect(s.detail_score[5].points).toBe(10)
        expect(s.classe).toBe(classeScore(s.score))
    })

    it('un DSCR seulement indicatif compte moins qu’un DSCR prouvé', () => {
        const reel = syntheseDecision({ ...base, dscr_reel: 2 })
        const indicatif = syntheseDecision({ ...base, dscr_indicatif: 2 })
        expect(indicatif.detail_score[1].points).toBeLessThan(reel.detail_score[1].points)
    })

    it('classes A à E', () => {
        expect([85, 70, 55, 40, 10].map(classeScore)).toEqual(['A', 'B', 'C', 'D', 'E'])
    })

    it('confiance = part des données présentes, avec la liste des manquantes', () => {
        expect(confianceDossier([{ libelle: 'a', present: true }, { libelle: 'b', present: false }])).toEqual({ pct: 50, manquants: ['b'] })
    })

    it('échéancier mensuel : fin de mois, le reliquat sur la dernière échéance', () => {
        const e = echeancier({ montant: 1000, periode_mois: 3, debut: new Date(2027, 0, 15) })
        expect(e.map((x) => x.date)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30'])
        expect(e.map((x) => x.montant)).toEqual([333, 333, 334])
        expect(echeancier({ montant: 0, periode_mois: 3, debut: new Date() })).toEqual([])
    })

    it('risques : capacité non prouvée, change USD et garanties absentes', () => {
        const r = risquesDossier({ type: 'membre', dscr: null, saisons_actives: 1, part_premier_produit_pct: 80, jours_depuis_derniere_livraison: 500, couverture_garanties_pct: null, devise: 'USD', remboursement: comportementRemboursement([]), kyc_ou_docs_complets: false })
        const noms = r.map((x) => x.risque)
        expect(noms).toContain('Capacité de remboursement non prouvée')
        expect(noms).toContain('Change (crédit en USD, revenus en CDF)')
        expect(noms).toContain('Absence de garantie chiffrée')
        expect(r.find((x) => x.risque.startsWith('Dépendance'))?.niveau).toBe('Moyen')
    })

    it('saisons : période, prix moyen, produits, participants et ventes par mois', () => {
        expect(periodeSaison('A', 2025)).toBe('sept. 2025 – janv. 2026')
        const r = resumerLivraisons([
            { date: '2026-03-10', quantite: 100, produit: 'Maïs', prix_indicatif_cdf: 500, membre: 1 },
            { date: '2026-04-10', quantite: 100, produit: 'Haricot', prix_indicatif_cdf: 1500, membre: 2 },
        ], { maintenant: new Date('2026-05-01') })
        expect(r.par_saison[0]).toMatchObject({ code: 'B', prix_moyen_cdf: 1000, produits: ['Maïs', 'Haricot'], participants: 2, periode: 'févr. – juin 2026' })
        expect(r.par_mois[2]).toMatchObject({ libelle: 'Mar', quantite: 100, valeur_cdf: 50000 })
        expect(r.par_mois[0].valeur_cdf).toBeNull()
    })
})
