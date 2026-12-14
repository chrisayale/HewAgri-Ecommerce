import { calculerCommissionVente, calculerCommissionKivugreen } from '../helper.commissioncooperative';

describe('calculerCommissionVente', () => {
  it('calcule la commission et le net producteur pour un taux donné', () => {
    const r = calculerCommissionVente({ prix_unitaire: 1000, qte: 10, taux_commission_vente: 15 });
    expect(r.montant_brut_producteur).toBe(10000);
    expect(r.taux_commission_applique).toBe(15);
    expect(r.montant_commission_cooperative).toBe(1500);
    expect(r.montant_net_producteur).toBe(8500);
  });

  it('retombe sur un taux de 0 si absent/null/undefined (aucune commission)', () => {
    expect(calculerCommissionVente({ prix_unitaire: 500, qte: 2, taux_commission_vente: undefined }).taux_commission_applique).toBe(0);
    expect(calculerCommissionVente({ prix_unitaire: 500, qte: 2, taux_commission_vente: null }).montant_commission_cooperative).toBe(0);
  });

  it('le net producteur = brut quand le taux est 0', () => {
    const r = calculerCommissionVente({ prix_unitaire: 200, qte: 5, taux_commission_vente: 0 });
    expect(r.montant_net_producteur).toBe(1000);
    expect(r.montant_commission_cooperative).toBe(0);
  });

  it('taux à 100% : tout le montant est retenu par la coopérative', () => {
    const r = calculerCommissionVente({ prix_unitaire: 300, qte: 4, taux_commission_vente: 100 });
    expect(r.montant_commission_cooperative).toBe(1200);
    expect(r.montant_net_producteur).toBe(0);
  });

  it('accepte des chaînes numériques (multipart/legacy) sans planter', () => {
    const r = calculerCommissionVente({ prix_unitaire: '1000' as any, qte: '3' as any, taux_commission_vente: '10' as any });
    expect(r.montant_brut_producteur).toBe(3000);
    expect(r.montant_commission_cooperative).toBe(300);
  });
});

describe('calculerCommissionKivugreen - ventilation du paiement client confirmé', () => {
  it('prélève la commission KivuGreen (fraction) sur le prix total, le reste est net coopérative', () => {
    const r = calculerCommissionKivugreen({ prix_total: 10000, commission_price: 0.05 });
    expect(r.montant_commission_kivugreen).toBe(500);
    expect(r.montant_net_cooperative).toBe(9500);
    expect(r.taux_commission_kivugreen_applique).toBe(0.05);
  });

  it('retombe sur un taux de 0 si absent/null/undefined (aucune commission)', () => {
    const r = calculerCommissionKivugreen({ prix_total: 10000, commission_price: undefined });
    expect(r.montant_commission_kivugreen).toBe(0);
    expect(r.montant_net_cooperative).toBe(10000);
    expect(calculerCommissionKivugreen({ prix_total: 10000, commission_price: null }).montant_commission_kivugreen).toBe(0);
  });

  it('montant_commission_kivugreen + montant_net_cooperative = prix_total (jamais de perte)', () => {
    const r = calculerCommissionKivugreen({ prix_total: 7777, commission_price: 0.025 });
    expect(r.montant_commission_kivugreen + r.montant_net_cooperative).toBeCloseTo(7777, 6);
  });
});
