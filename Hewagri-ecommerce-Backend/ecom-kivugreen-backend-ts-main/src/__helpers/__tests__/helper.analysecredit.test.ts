import { resumerLivraisons, enCDF, moisEcoules, comportementRemboursement, syntheseDecision, classeScore, confianceDossier, echeancier, risquesDossier, periodeSaison, tableauSaisonsCredit, echeanceParSaison } from '../helper.analysecredit'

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

describe('tableau saison par saison et cash flow', () => {
    const liv = (date: string, quantite: number, prix: number | null, montant?: number, net?: number) => ({ date, quantite, produit: 'Maïs', prix_indicatif_cdf: prix, montant_cdf: montant ?? null, revenu_net_cdf: net ?? null })
    const dep = (campagne: string, annee: number, poste: string, montant_cdf: number) => ({ campagne, annee, poste, libelle: poste, montant_cdf })

    it('déduit les dépenses de chaque saison du revenu de cette saison', () => {
        const r = tableauSaisonsCredit({
            type: 'membre', taux_commission_pct: 0, montant_cdf: 120000, periode_mois: 12,
            livraisons: [liv('2026-03-10', 100, 1000), liv('2026-07-10', 50, 1000)],
            depenses: [dep('B', 2026, 'semences_plants', 30000), dep('B', 2026, 'main_oeuvre', 20000)],
        })
        const b = r.saisons.find((x) => x.cle === '2026-B')!
        expect(b.revenu_retenu_cdf).toBe(100000)
        expect(b.depenses_cdf).toBe(50000)
        expect(b.cash_flow_net_cdf).toBe(50000)
        expect(b.marge_pct).toBe(50)
        expect(b.depenses_par_poste.map((p) => p.poste)).toEqual(['semences_plants', 'main_oeuvre'])
        expect(r.saisons_sans_depenses).toEqual(['Saison C 2026'])
        // Fenêtre = A 2025 (vide), B 2026, C 2026 : CF moyen = 100 000 / 3 ; échéance/saison = 120 000 / 3
        expect(r.fenetre).toEqual(['Saison A 2025', 'Saison B 2026', 'Saison C 2026'])
        expect(r.cash_flow_moyen_saison_cdf).toBe(33333)
        expect(r.echeance_nouvelle_saison_cdf).toBe(40000)
        expect(r.dscr).toBe(0.83)
        expect(r.dscr_source).toBe('indicatif')
    })

    it('une saison avec seulement des dépenses compte (cash flow négatif)', () => {
        const r = tableauSaisonsCredit({ type: 'membre', taux_commission_pct: 0, montant_cdf: 100, periode_mois: 4, livraisons: [liv('2026-03-10', 10, 100)], depenses: [dep('A', 2026, 'engrais_amendements', 400)] })
        expect(r.saisons.map((x) => x.cle)).toEqual(['2026-B', '2026-C', '2026-A'])
        expect(r.saisons.find((x) => x.cle === '2026-C')!.livraisons).toBe(0)
        expect(r.saisons.find((x) => x.cle === '2026-A')!.cash_flow_net_cdf).toBe(-400)
        expect(r.totaux_fenetre.cash_flow_net_cdf).toBe(600)
    })

    it('les crédits en cours réduisent le DSCR', () => {
        const base = { type: 'membre' as const, taux_commission_pct: 0, montant_cdf: 120000, periode_mois: 12, livraisons: [liv('2026-03-10', 100, 1000)], depenses: [] }
        // 100 000 sur 12 mois = 33 333 par saison ; échéance 40 000 (+ 40 000 de crédits en cours)
        expect(tableauSaisonsCredit(base).dscr).toBe(0.83)
        expect(tableauSaisonsCredit({ ...base, service_dette_existante_saison_cdf: 40000 }).dscr).toBe(0.42)
    })

    it('revenu réel prioritaire, net de commission ; revenu estimé net de la commission coop', () => {
        const r = tableauSaisonsCredit({ type: 'membre', taux_commission_pct: 10, montant_cdf: 1000, periode_mois: 4, livraisons: [liv('2026-03-10', 10, 100, 2000, 1800), liv('2026-04-10', 10, 100)], depenses: [] })
        const b = r.saisons.find((x) => x.cle === '2026-B')!
        expect(b.revenu_reel_cdf).toBe(1800)
        expect(b.revenu_indicatif_cdf).toBe(900)
        expect(b.source).toBe('mixte')
    })

    it('coopérative : seule sa commission est un revenu propre', () => {
        const r = tableauSaisonsCredit({ type: 'cooperative', taux_commission_pct: 5, montant_cdf: 1000, periode_mois: 4, livraisons: [liv('2026-03-10', 100, 1000)], depenses: [] })
        expect(r.saisons.find((x) => x.cle === '2026-B')!.revenu_retenu_cdf).toBe(5000)
        const sans = tableauSaisonsCredit({ type: 'cooperative', taux_commission_pct: 0, montant_cdf: 1000, periode_mois: 4, livraisons: [liv('2026-03-10', 100, 1000)], depenses: [] })
        expect(sans.dscr).toBeNull()
    })

    it('fenêtre : seules les 3 dernières saisons actives comptent', () => {
        const r = tableauSaisonsCredit({
            type: 'membre', taux_commission_pct: 0, montant_cdf: 1000, periode_mois: 4, depenses: [],
            livraisons: [liv('2024-03-10', 1000, 1000), liv('2025-03-10', 1, 1000), liv('2025-07-10', 1, 1000), liv('2025-10-10', 1, 1000)],
        })
        expect(r.fenetre).toEqual(['Saison B 2025', 'Saison C 2025', 'Saison A 2025'])
        expect(r.cash_flow_moyen_saison_cdf).toBe(1000)
    })

    it('coopérative : le revenu encaissé remplace l’estimation de la saison', () => {
        const r = tableauSaisonsCredit({
            type: 'cooperative', taux_commission_pct: 5, montant_cdf: 3000, periode_mois: 12, depenses: [],
            livraisons: [liv('2026-03-10', 100, 1000), liv('2026-07-10', 100, 1000)],
            revenus_reels_saison: [{ campagne: 'B', annee: 2026, montant_cdf: 9000 }],
        })
        const b = r.saisons.find((x) => x.cle === '2026-B')!, c = r.saisons.find((x) => x.cle === '2026-C')!
        expect([b.revenu_retenu_cdf, b.source]).toEqual([9000, 'reel'])
        expect([c.revenu_retenu_cdf, c.source]).toEqual([5000, 'indicatif'])
        expect(r.dscr_source).toBe('mixte')
    })

    it('échéance par saison = capital / (mois / 4), au moins une saison', () => {
        expect(echeanceParSaison(120000, 12)).toBe(40000)
        expect(echeanceParSaison(100, 2)).toBe(100)
        expect(echeanceParSaison(null, 12)).toBeNull()
    })
})

import { lireDateProduction } from '../helper.dossierscredit'
describe('lecture des dates de production', () => {
    it('jj-mm-aaaa (point de vente) : 02-12-2026 = 2 décembre, pas 12 février', () => {
        const d = lireDateProduction('02-12-2026')!
        expect([d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]).toEqual([2026, 12, 2])
        expect(lireDateProduction('5/3/2025')!.getUTCMonth()).toBe(2)
    })
    it('ISO, date invalide avec repli, valeur vide', () => {
        expect(lireDateProduction('2024-05-24')!.toISOString().slice(0, 10)).toBe('2024-05-24')
        expect(lireDateProduction('31-02-2026', '2026-01-10')!.toISOString().slice(0, 10)).toBe('2026-01-10')
        expect(lireDateProduction(null)).toBeNull()
    })
})

describe('régularité de la production', () => {
    const l = (date: string) => ({ date, quantite: 100, produit: 'Maïs' })
    it('une longue interruption est signalée et la régularité se juge sur 2 ans', () => {
        const r = resumerLivraisons([l('2024-03-10'), l('2024-07-10'), l('2024-10-10'), l('2026-10-10')], { maintenant: new Date('2026-12-16') })
        expect(r.saisons_actives).toBe(4)
        expect(r.saisons_recentes).toBe(1)
        expect(r.interruption).toEqual({ saisons: 5, de: 'Saison A 2024', a: 'Saison A 2026' })
        const s = syntheseDecision({ type: 'cooperative', montant_cdf: 1000, periode_mois: 4, remboursement: comportementRemboursement([], 1), saisons_actives: 4, saisons_recentes: 1, interruption: r.interruption, jours_depuis_derniere_livraison: 60 } as any)
        expect(s.points_forts.join(' ')).not.toMatch(/régulières/)
        expect(s.points_attention.join(' ')).toMatch(/interrompue pendant 5 saisons/)
    })
    it('pièces obligatoires non déterminables sans forme juridique', () => {
        const s = syntheseDecision({ type: 'cooperative', montant_cdf: 1000, periode_mois: 4, remboursement: comportementRemboursement([], 1), documents_obligatoires_ratio: null, nb_documents_deposes: 2 } as any)
        const k = s.detail_score.find((x) => x.critere === 'KYC et documents')!
        expect(k.points).toBe(2)
        expect(k.justification).toMatch(/non déterminables/)
    })
})
