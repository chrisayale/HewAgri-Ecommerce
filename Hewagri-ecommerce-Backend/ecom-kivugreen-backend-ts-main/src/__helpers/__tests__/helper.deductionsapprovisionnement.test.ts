import { calculerDeductionsApprovisionnement } from '../helper.deductionsapprovisionnement';

describe('calculerDeductionsApprovisionnement', () => {
  it('calcule les 2 commissions (fraction KivuGreen + pourcentage coopérative) et le net', () => {
    const r = calculerDeductionsApprovisionnement({ montant_brut: 10000, commission_price: 0.05, taux_commission_vente: 10 });
    expect(r.montant_commission_kivugreen).toBe(500);
    expect(r.montant_commission_cooperative).toBe(1000);
    expect(r.montant_net).toBe(8500);
  });

  it('applique une retenue éventuelle en plus des commissions', () => {
    const r = calculerDeductionsApprovisionnement({ montant_brut: 10000, commission_price: 0.05, taux_commission_vente: 10, retenue: 200 });
    expect(r.retenue).toBe(200);
    expect(r.montant_net).toBe(8300);
  });

  it('retombe sur 0 si les taux/retenue sont absents (aucune déduction)', () => {
    const r = calculerDeductionsApprovisionnement({ montant_brut: 5000, commission_price: undefined, taux_commission_vente: null });
    expect(r.montant_commission_kivugreen).toBe(0);
    expect(r.montant_commission_cooperative).toBe(0);
    expect(r.montant_net).toBe(5000);
  });

  it("n'applique jamais la commission coopérative comme une fraction par erreur (bien divisée par 100)", () => {
    const r = calculerDeductionsApprovisionnement({ montant_brut: 1000, commission_price: 0, taux_commission_vente: 100 });
    expect(r.montant_commission_cooperative).toBe(1000);
    expect(r.montant_net).toBe(0);
  });
});
