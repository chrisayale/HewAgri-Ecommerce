import { calculerCashFlowSaison, posteDepenseValide, POSTES_DEPENSE, repartirCreditsSaison, resumerLivraisonsSaison, saisonDeLivraison, livraisonDansSaison, dateLivraison } from '../helper.cashflowsaison';

describe('helper.cashflowsaison', () => {
    describe('posteDepenseValide', () => {
        it('accepte les 8 postes officiels', () => {
            for (const p of POSTES_DEPENSE) expect(posteDepenseValide(p)).toBe(true);
        });
        it('rejette un poste inconnu', () => {
            expect(posteDepenseValide('voyage')).toBe(false);
        });
    });

    describe('calculerCashFlowSaison', () => {
        it('calcule le revenu NET (après commissions) moins dépenses moins crédits', () => {
            const r = calculerCashFlowSaison({
                revenus: [{ montant_cdf: 100000, montant_commission_kivugreen: 5000, montant_commission_cooperative: 10000 }],
                depenses: [{ poste: 'semences_plants', montant: 20000 }, { poste: 'main_oeuvre', montant: 15000 }],
                credits: [{ montant: 10000 }],
            });
            expect(r.total_revenus_net).toBe(85000); // 100000 - 5000 - 10000
            expect(r.total_depenses).toBe(35000);
            expect(r.total_credits_saison).toBe(10000);
            expect(r.cash_flow_net).toBe(40000); // 85000 - 35000 - 10000
        });

        it('regroupe les dépenses par poste, y compris les postes à 0', () => {
            const r = calculerCashFlowSaison({ revenus: [], depenses: [{ poste: 'irrigation_eau', montant: 500 }], credits: [] });
            expect(r.depenses_par_poste.irrigation_eau).toBe(500);
            expect(r.depenses_par_poste.semences_plants).toBe(0);
        });

        it("reclasse un poste inconnu dans 'autres_charges' plutôt que de le perdre", () => {
            const r = calculerCashFlowSaison({ revenus: [], depenses: [{ poste: 'inconnu', montant: 300 }], credits: [] });
            expect(r.depenses_par_poste.autres_charges).toBe(300);
            expect(r.total_depenses).toBe(300);
        });

        it('cash_flow_net peut être négatif (dépenses/crédits > revenus)', () => {
            const r = calculerCashFlowSaison({ revenus: [{ montant_cdf: 1000, montant_commission_kivugreen: 0, montant_commission_cooperative: 0 }], depenses: [{ poste: 'autres_charges', montant: 2000 }], credits: [] });
            expect(r.cash_flow_net).toBe(-1000);
        });
    });

    describe('repartirCreditsSaison', () => {
        it("n'engage que les crédits validés (status 1)", () => {
            const r = repartirCreditsSaison([
                { montant: 100, status: 1 }, { montant: 50, status: 0 },
                { montant: 30, status: 2 }, { montant: 999, status: 3 },
            ])
            expect(r.total_engages).toBe(100)
            expect(r.nb_engages).toBe(1)
            expect(r.total_en_cours).toBe(80)
            expect(r.nb_en_cours).toBe(2)
            expect(r.nb_rejetes).toBe(1)
        })

        it('traite un statut absent comme en attente', () => {
            const r = repartirCreditsSaison([{ montant: 40 }])
            expect(r.total_engages).toBe(0)
            expect(r.total_en_cours).toBe(40)
        })
    })

    describe('resumerLivraisonsSaison', () => {
        it('sépare les livraisons valorisées de celles en contrôle qualité, en kg', () => {
            const r = resumerLivraisonsSaison([
                { qte: 10, equival_kgs: 100, montant_cdf: 5000 },
                { qte: 2, equival_kgs: 1000, montant_cdf: null },
                { qte: 300, montant_cdf: 0 },
            ])
            expect(r.nb_livraisons).toBe(3)
            expect(r.nb_valorisees).toBe(1)
            expect(r.nb_en_attente).toBe(2)
            expect(r.kg_livres).toBe(1000 + 2000 + 300)
            expect(r.kg_en_attente).toBe(2300)
        })

        it('renvoie des zéros sans livraison', () => {
            expect(resumerLivraisonsSaison([])).toEqual({ nb_livraisons: 0, nb_valorisees: 0, nb_en_attente: 0, kg_livres: 0, kg_en_attente: 0 })
        })
    })

    describe('saisonDeLivraison', () => {
        it('privilégie la saison du lot de stock', () => {
            expect(saisonDeLivraison({ stock_campagne: 'B', stock_annee: 2025, date_production: '02-12-2026' })).toEqual({ campagne: 'B', annee: 2025 })
        })
        it('déduit la saison de la date de livraison si le lot n\'en a pas', () => {
            expect(saisonDeLivraison({ date_production: '02-12-2026' })).toEqual({ campagne: 'A', annee: 2026 })
            expect(saisonDeLivraison({ date_production: '15-01-2027' })).toEqual({ campagne: 'A', annee: 2026 })
            expect(saisonDeLivraison({ date_production: '10-04-2026' })).toEqual({ campagne: 'B', annee: 2026 })
            expect(saisonDeLivraison({ date_production: '10-07-2026' })).toEqual({ campagne: 'C', annee: 2026 })
        })
        it('lit aussi les dates AAAA-MM-JJ sans se replier sur createdAt', () => {
            const createdAt = new Date(2026, 11, 16)
            expect(saisonDeLivraison({ date_production: '2024-01-15', createdAt })).toEqual({ campagne: 'A', annee: 2023 })
            expect(saisonDeLivraison({ date_production: '2024-02-01', createdAt })).toEqual({ campagne: 'B', annee: 2024 })
            expect(saisonDeLivraison({ date_production: '2024-08-31', createdAt })).toEqual({ campagne: 'C', annee: 2024 })
            expect(saisonDeLivraison({ date_production: '2024-09-01', createdAt })).toEqual({ campagne: 'A', annee: 2024 })
            expect(saisonDeLivraison({ date_production: '01/02/2024', createdAt })).toEqual({ campagne: 'B', annee: 2024 })
        })
        it('garde le jour calendaire d\'une date seule', () => {
            const d = dateLivraison('2024-02-01')!
            expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2024, 1, 1])
            expect(dateLivraison('pas une date', '2025-03-04T10:00:00Z')?.toISOString()).toBe('2025-03-04T10:00:00.000Z')
            expect(dateLivraison(null)).toBeNull()
        })
        it('se replie sur createdAt, et renvoie null sans aucune date', () => {
            expect(saisonDeLivraison({ createdAt: new Date(2026, 2, 3) })).toEqual({ campagne: 'B', annee: 2026 })
            expect(saisonDeLivraison({})).toBeNull()
        })
        it('livraisonDansSaison filtre par campagne et année', () => {
            const l = { date_production: '02-12-2026' }
            expect(livraisonDansSaison(l, 'A', 2026)).toBe(true)
            expect(livraisonDansSaison(l, 'B', 2026)).toBe(false)
            expect(livraisonDansSaison(l, undefined, 2026)).toBe(true)
            expect(livraisonDansSaison(l, 'A', 2025)).toBe(false)
        })
    })
});
