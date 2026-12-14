import { calculerPrixProposeAutomatique, calculerVentilationPrixVente, validerMiseEnLigne } from '../helper.marketplacepricing';

describe('helper.marketplacepricing', () => {
    describe('calculerPrixProposeAutomatique', () => {
        it('propose un prix qui couvre exactement le coût après commissions (net = coût)', () => {
            const prix = calculerPrixProposeAutomatique({ cout_unitaire: 850, commission_price: 0.05, taux_commission_vente: 10 });
            // 850 / (1 - 0.05 - 0.10) = 850 / 0.85 = 1000
            expect(prix).toBe(1000);
        });

        it('retourne le coût tel quel si le coût est nul ou négatif', () => {
            expect(calculerPrixProposeAutomatique({ cout_unitaire: 0, commission_price: 0.05, taux_commission_vente: 10 })).toBe(0);
        });

        it('plafonne la somme des taux pour éviter une division par <= 0', () => {
            const prix = calculerPrixProposeAutomatique({ cout_unitaire: 100, commission_price: 0.6, taux_commission_vente: 60 });
            expect(prix).toBeGreaterThan(0);
            expect(Number.isFinite(prix)).toBe(true);
        });
    });

    describe('calculerVentilationPrixVente', () => {
        it('calcule les deux commissions sur le prix de VENTE (pas sur le coût)', () => {
            const v = calculerVentilationPrixVente({ prix_vente: 1000, cout_unitaire: 850, commission_price: 0.05, taux_commission_vente: 10 });
            expect(v.montant_commission_kivugreen).toBe(50);
            expect(v.montant_commission_cooperative).toBe(100);
            expect(v.montant_net).toBe(850);
            expect(v.sous_le_cout).toBe(false);
        });

        it('alerte sous_le_cout=true si le net ne couvre pas le coût', () => {
            const v = calculerVentilationPrixVente({ prix_vente: 900, cout_unitaire: 850, commission_price: 0.05, taux_commission_vente: 10 });
            // net = 900 - 45 - 90 = 765 < 850
            expect(v.montant_net).toBe(765);
            expect(v.sous_le_cout).toBe(true);
        });
    });

    describe('validerMiseEnLigne', () => {
        it('rejette un prix <= 0', () => {
            expect(validerMiseEnLigne({ qte_en_ligne: 10, qte_disponible: 100, prix_vente: 0 }).autorise).toBe(false);
        });
        it('rejette une quantité <= 0', () => {
            expect(validerMiseEnLigne({ qte_en_ligne: 0, qte_disponible: 100, prix_vente: 500 }).autorise).toBe(false);
        });
        it('rejette une quantité supérieure au stock disponible', () => {
            const d = validerMiseEnLigne({ qte_en_ligne: 150, qte_disponible: 100, prix_vente: 500 });
            expect(d.autorise).toBe(false);
            expect(d.motif_rejet).toMatch(/dépasse/);
        });
        it('accepte une quantité valide', () => {
            expect(validerMiseEnLigne({ qte_en_ligne: 50, qte_disponible: 100, prix_vente: 500 }).autorise).toBe(true);
        });
    });
});
