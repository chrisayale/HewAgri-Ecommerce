import { calculerCashFlowMembre, calculerCashFlowCooperative, calculerDSCR } from '../helper.cashflowengine';

describe('calculerCashFlowMembre - agrégation multi-coopératives, ventilée par saison', () => {
  it('additionne revenus nets + rétributions en encaissements, dépenses + échéances crédits en décaissements', () => {
    const resultat = calculerCashFlowMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 8000 }],
      retributions: [{ campagne: 'B', annee: 2026, montant: 2000 }],
      depenses_production: [{ campagne: 'B', annee: 2026, montant: 3000 }],
      echeances_credits: [{ campagne: 'B', annee: 2026, montant: 1000 }],
      taux_change: 2800,
    });

    expect(resultat.total_encaissements_cdf).toBe(10000);
    expect(resultat.total_decaissements_cdf).toBe(4000);
    expect(resultat.cash_flow_net_cdf).toBe(6000);
    expect(resultat.par_saison).toHaveLength(1);
    expect(resultat.par_saison[0].saison).toBe('2026-B');
  });

  it('ventile correctement sur plusieurs saisons (coopératives différentes confondues)', () => {
    const resultat = calculerCashFlowMembre({
      revenus_approvisionnement: [
        { campagne: 'A', annee: 2025, montant: 5000 },
        { campagne: 'B', annee: 2026, montant: 7000 },
      ],
      retributions: [],
      depenses_production: [{ campagne: 'A', annee: 2025, montant: 1000 }],
      echeances_credits: [],
      taux_change: 2800,
    });

    expect(resultat.par_saison).toHaveLength(2);
    const saisonA = resultat.par_saison.find(s => s.saison === '2025-A');
    expect(saisonA?.cash_flow_net_cdf).toBe(4000);
  });

  it('convertit le cash flow net et la capacité de remboursement en USD via le taux global', () => {
    const resultat = calculerCashFlowMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 28000 }],
      retributions: [],
      depenses_production: [],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.cash_flow_net_usd).toBe(10);
    expect(resultat.capacite_remboursement_estimee_usd).toBe(10);
  });

  it('dérive la saison depuis `date` quand campagne/annee explicites sont absentes', () => {
    const resultat = calculerCashFlowMembre({
      revenus_approvisionnement: [{ date: '2026-03-15', montant: 5000 }],
      retributions: [],
      depenses_production: [],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.par_saison[0].campagne).toBe('B');
    expect(resultat.par_saison[0].annee).toBe(2026);
  });

  it('capacité de remboursement estimée ne descend jamais sous 0 (cash flow négatif)', () => {
    const resultat = calculerCashFlowMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 1000 }],
      retributions: [],
      depenses_production: [{ campagne: 'B', annee: 2026, montant: 5000 }],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.cash_flow_net_cdf).toBe(-4000);
    expect(resultat.capacite_remboursement_estimee_cdf).toBe(0);
  });
});

describe('calculerCashFlowCooperative', () => {
  it('additionne ventes nettes + adhésions, soustrait rétributions + pénalités + échéances crédits', () => {
    const resultat = calculerCashFlowCooperative({
      ventes_nettes: [{ campagne: 'B', annee: 2026, montant: 50000 }],
      adhesions: [{ campagne: 'B', annee: 2026, montant: 5000 }],
      retributions_versees: [{ campagne: 'B', annee: 2026, montant: 20000 }],
      penalites: [{ campagne: 'B', annee: 2026, montant: 2000 }],
      echeances_credits: [{ campagne: 'B', annee: 2026, montant: 8000 }],
      taux_change: 2800,
    });

    expect(resultat.total_encaissements_cdf).toBe(55000);
    expect(resultat.total_decaissements_cdf).toBe(30000);
    expect(resultat.cash_flow_net_cdf).toBe(25000);
  });
});

describe('calculerDSCR', () => {
  it('capacité "suffisante" quand le cash flow couvre largement le crédit demandé (>=1.2)', () => {
    expect(calculerDSCR({ cash_flow_disponible: 12000, montant_credit_demande: 10000 })).toEqual({ dscr: 1.2, capacite_couverture: 'suffisante' });
  });

  it('capacité "limite" entre 0.8 et 1.2', () => {
    const r = calculerDSCR({ cash_flow_disponible: 9000, montant_credit_demande: 10000 });
    expect(r.dscr).toBe(0.9);
    expect(r.capacite_couverture).toBe('limite');
  });

  it('capacité "insuffisante" en dessous de 0.8', () => {
    const r = calculerDSCR({ cash_flow_disponible: 3000, montant_credit_demande: 10000 });
    expect(r.capacite_couverture).toBe('insuffisante');
  });

  it('traite un cash flow négatif comme 0 (jamais de DSCR négatif)', () => {
    expect(calculerDSCR({ cash_flow_disponible: -5000, montant_credit_demande: 10000 }).dscr).toBe(0);
  });

  it('insuffisante par défaut sans montant de crédit demandé', () => {
    expect(calculerDSCR({ cash_flow_disponible: 10000, montant_credit_demande: 0 }).capacite_couverture).toBe('insuffisante');
  });
});
