import { validerReversementManuel, peutLancerReversementAutomatique, calculerRecapitulatifFinancier } from '../helper.reversement';

describe('validerReversementManuel', () => {
  it('rejette un montant <= 0', () => {
    expect(validerReversementManuel({ montant: 0, operateur: 'M-Pesa', numero_transaction: 'T1', capture_ecran_presente: true }).autorise).toBe(false);
  });

  it('rejette un opérateur inconnu', () => {
    expect(validerReversementManuel({ montant: 1000, operateur: 'PayPal', numero_transaction: 'T1', capture_ecran_presente: true }).autorise).toBe(false);
  });

  it('rejette un numéro de transaction manquant', () => {
    expect(validerReversementManuel({ montant: 1000, operateur: 'Banque', numero_transaction: '', capture_ecran_presente: true }).autorise).toBe(false);
  });

  it("rejette l'absence de capture d'écran", () => {
    const d = validerReversementManuel({ montant: 1000, operateur: 'Orange Money', numero_transaction: 'T1', capture_ecran_presente: false });
    expect(d.autorise).toBe(false);
    expect(d.motif_rejet).toMatch(/capture/i);
  });

  it('accepte une saisie complète et valide', () => {
    expect(
      validerReversementManuel({ montant: 50000, operateur: 'Afrimoney', numero_transaction: 'TX-123', capture_ecran_presente: true }).autorise
    ).toBe(true);
  });
});

describe('peutLancerReversementAutomatique', () => {
  it("refuse si l'API n'est pas active", () => {
    expect(peutLancerReversementAutomatique({ montant: 1000, apiActive: false }).autorise).toBe(false);
  });

  it('refuse un montant <= 0 même API active', () => {
    expect(peutLancerReversementAutomatique({ montant: 0, apiActive: true }).autorise).toBe(false);
  });

  it('autorise avec API active et montant positif', () => {
    expect(peutLancerReversementAutomatique({ montant: 1000, apiActive: true }).autorise).toBe(true);
  });
});

describe('calculerRecapitulatifFinancier', () => {
  it('agrège ventes payées et reversements réussis PAR devise, calcule le solde restant', () => {
    const recap = calculerRecapitulatifFinancier({
      ventesPayees: [
        { prix_total: 10000, montant_commission_kivugreen: 500, montant_net_cooperative: 9500, currency: 'CDF' },
        { prix_total: 20000, montant_commission_kivugreen: 1000, montant_net_cooperative: 19000, currency: 'CDF' },
        { prix_total: 100, montant_commission_kivugreen: 5, montant_net_cooperative: 95, currency: 'USD' },
      ],
      reversements: [
        { montant: 9500, currency: 'CDF', statut: 'reussi' },
        { montant: 5000, currency: 'CDF', statut: 'en_attente' }, // jamais compté
        { montant: 2000, currency: 'CDF', statut: 'echoue' }, // jamais compté
      ],
    });

    expect(recap.CDF.total_ventes_encaissees).toBe(30000);
    expect(recap.CDF.total_commission_kivugreen).toBe(1500);
    expect(recap.CDF.total_net_cooperative).toBe(28500);
    expect(recap.CDF.total_deja_paye).toBe(9500);
    expect(recap.CDF.solde_restant).toBe(19000);

    expect(recap.USD.total_net_cooperative).toBe(95);
    expect(recap.USD.total_deja_paye).toBe(0);
    expect(recap.USD.solde_restant).toBe(95);
  });

  it('retourne des totaux à 0 pour une coopérative sans aucune vente/reversement', () => {
    const recap = calculerRecapitulatifFinancier({ ventesPayees: [], reversements: [] });
    expect(recap.CDF.solde_restant).toBe(0);
    expect(recap.USD.solde_restant).toBe(0);
  });

  it('ignore les champs de commission null (commandes antérieures au correctif)', () => {
    const recap = calculerRecapitulatifFinancier({
      ventesPayees: [{ prix_total: 5000, montant_commission_kivugreen: null, montant_net_cooperative: null, currency: 'CDF' }],
      reversements: [],
    });
    expect(recap.CDF.total_ventes_encaissees).toBe(5000);
    expect(recap.CDF.total_commission_kivugreen).toBe(0);
    expect(recap.CDF.total_net_cooperative).toBe(0);
  });
});
