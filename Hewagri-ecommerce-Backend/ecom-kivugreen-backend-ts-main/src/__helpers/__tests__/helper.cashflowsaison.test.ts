import { calculerCashFlowSaison, posteDepenseValide, POSTES_DEPENSE } from '../helper.cashflowsaison';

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
});
