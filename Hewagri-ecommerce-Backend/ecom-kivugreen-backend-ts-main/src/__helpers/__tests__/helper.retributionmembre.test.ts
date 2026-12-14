import { validerRetributionCash, validerRetributionMobileMoney, calculerRecapitulatifMembre } from '../helper.retributionmembre';

describe('validerRetributionCash', () => {
  it('rejette un montant <= 0', () => {
    expect(validerRetributionCash({ montant: 0, est_retrait_tiers: false, photo_mandataire_presente: false, procuration_presente: false }).autorise).toBe(false);
  });

  it('autorise un paiement cash simple (pas de tiers) sans aucune preuve de procuration', () => {
    const d = validerRetributionCash({ montant: 5000, est_retrait_tiers: false, photo_mandataire_presente: false, procuration_presente: false });
    expect(d.autorise).toBe(true);
  });

  it('rejette un retrait par un tiers sans nom du mandataire', () => {
    const d = validerRetributionCash({ montant: 5000, est_retrait_tiers: true, photo_mandataire_presente: true, procuration_presente: true });
    expect(d.autorise).toBe(false);
    expect(d.motif_rejet).toMatch(/nom complet/i);
  });

  it('rejette un retrait par un tiers sans photo du mandataire', () => {
    const d = validerRetributionCash({ montant: 5000, est_retrait_tiers: true, nom_mandataire: 'Jean Kabila', photo_mandataire_presente: false, procuration_presente: true });
    expect(d.autorise).toBe(false);
    expect(d.motif_rejet).toMatch(/photo/i);
  });

  it('rejette un retrait par un tiers sans image de procuration', () => {
    const d = validerRetributionCash({ montant: 5000, est_retrait_tiers: true, nom_mandataire: 'Jean Kabila', photo_mandataire_presente: true, procuration_presente: false });
    expect(d.autorise).toBe(false);
    expect(d.motif_rejet).toMatch(/procuration/i);
  });

  it('autorise un retrait par un tiers avec toutes les preuves', () => {
    const d = validerRetributionCash({ montant: 5000, est_retrait_tiers: true, nom_mandataire: 'Jean Kabila', photo_mandataire_presente: true, procuration_presente: true });
    expect(d.autorise).toBe(true);
  });
});

describe('validerRetributionMobileMoney', () => {
  it('rejette sans numéro de téléphone', () => {
    const d = validerRetributionMobileMoney({ montant: 1000, numero_transaction: 'TX-1', capture_ecran_presente: true });
    expect(d.autorise).toBe(false);
  });

  it('rejette sans numéro de transaction', () => {
    const d = validerRetributionMobileMoney({ montant: 1000, telephone_destinataire: '+243800000000', capture_ecran_presente: true });
    expect(d.autorise).toBe(false);
  });

  it("rejette sans capture d'écran", () => {
    const d = validerRetributionMobileMoney({ montant: 1000, telephone_destinataire: '+243800000000', numero_transaction: 'TX-1', capture_ecran_presente: false });
    expect(d.autorise).toBe(false);
  });

  it('autorise une rétribution mobile money complète', () => {
    const d = validerRetributionMobileMoney({ montant: 1000, telephone_destinataire: '+243800000000', numero_transaction: 'TX-1', capture_ecran_presente: true });
    expect(d.autorise).toBe(true);
  });
});

describe('calculerRecapitulatifMembre', () => {
  it('calcule le solde restant par devise à partir des livraisons et des rétributions réussies', () => {
    const recap = calculerRecapitulatifMembre({
      livraisons: [
        { montant_net_producteur: 8000, currency: 'CDF' },
        { montant_net_producteur: 2000, currency: 'CDF' },
      ],
      retributions: [
        { montant: 4000, currency: 'CDF', statut: 'reussi' },
        { montant: 9999, currency: 'CDF', statut: 'echoue' },
      ],
    });
    expect(recap.CDF.total_du).toBe(10000);
    expect(recap.CDF.total_deja_paye).toBe(4000);
    expect(recap.CDF.solde_restant).toBe(6000);
  });

  it('sépare correctement CDF et USD', () => {
    const recap = calculerRecapitulatifMembre({
      livraisons: [
        { montant_net_producteur: 100, currency: 'USD' },
        { montant_net_producteur: 50000, currency: 'CDF' },
      ],
      retributions: [],
    });
    expect(recap.USD.total_du).toBe(100);
    expect(recap.CDF.total_du).toBe(50000);
  });

  it('gère les listes vides et les champs null sans planter', () => {
    const recap = calculerRecapitulatifMembre({
      livraisons: [{ montant_net_producteur: null, currency: null }],
      retributions: [],
    });
    expect(recap.CDF.total_du).toBe(0);
    expect(recap.CDF.solde_restant).toBe(0);
  });
});
