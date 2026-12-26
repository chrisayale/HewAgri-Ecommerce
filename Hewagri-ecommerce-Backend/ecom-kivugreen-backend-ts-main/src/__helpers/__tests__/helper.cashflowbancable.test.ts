import { calculerCashFlowBancableMembre, calculerCashFlowBancableCooperative, calculerDSCRBancable, creditsEnDefaut, detteCreditsEnCdf, echeancesCreditsEnCdf } from '../helper.cashflowbancable';

describe('crédits en cours répartis sur leur durée', () => {
  const gapi = { montant: 98800, currency: 'USD', periode_remboursement: 36, date_validation: '2025-05-10T03:13:00.000Z', createdAt: '2025-05-02', campagne: 'B', annee: 2025 };
  const jour = new Date('2026-12-26T12:00:00Z');
  const total = (l: { montant: number }[]) => l.reduce((s, x) => s + x.montant, 0);

  it('ne met dans la trésorerie que les mensualités passées, et garde le reste visible', () => {
    const lignes = echeancesCreditsEnCdf([gapi], 2800, jour);
    const dette = detteCreditsEnCdf([gapi], 2800, jour);
    expect(lignes).toHaveLength(19); // du 10 juin 2025 au 10 décembre 2026
    expect(dette.total_cdf).toBe(276640000);
    expect(dette.echu_cdf).toBeCloseTo(total(lignes), 1);
    expect(dette.echu_cdf + dette.a_venir_cdf).toBeCloseTo(276640000, 1);
    expect(dette.derniere_echeance?.toISOString().slice(0, 10)).toBe('2028-05-10');
  });

  it('arrivé à terme, compte exactement le capital', () => {
    const fin = new Date('2030-01-01');
    expect(total(echeancesCreditsEnCdf([gapi], 2800, fin))).toBeCloseTo(276640000, 1);
    expect(detteCreditsEnCdf([gapi], 2800, fin)).toMatchObject({ a_venir_cdf: 0, prochaine_echeance_cdf: 0 });
  });

  it('gère la fin de mois : validé le 31 janvier, dû le 28 février', () => {
    const [l] = echeancesCreditsEnCdf([{ montant: 100, currency: 'CDF', periode_remboursement: 2, date_validation: '2026-01-31T10:00:00Z' }], 2800, jour);
    expect((l.date as Date).toISOString().slice(0, 10)).toBe('2026-02-28');
  });

  it('sans durée, garde le crédit en une fois sur sa saison', () => {
    expect(echeancesCreditsEnCdf([{ ...gapi, periode_remboursement: null }], 2800, jour)).toEqual([expect.objectContaining({ campagne: 'B', annee: 2025, montant: 276640000 })]);
  });

  it('signale les crédits en défaut, en CDF, sans les demandes ni les crédits en cours', () => {
    const d = creditsEnDefaut([
      { ...gapi, status: 1, statut_remboursement: 'en_cours' },
      { montant: 100, currency: 'USD', status: 1, statut_remboursement: 'defaut', date_validation: '2025-05-04' },
      { montant: 31550000, currency: 'CDF', status: 1, statut_remboursement: 'defaut' },
      { montant: 5, currency: 'CDF', status: 0, statut_remboursement: null },
    ], 2800);
    expect(d).toMatchObject({ nombre: 2, montant_cdf: 31830000 });
    expect(d.credits[0]).toEqual({ montant: 100, currency: 'USD', date_validation: '2025-05-04', date_echeance: null });
    expect(creditsEnDefaut([], 2800)).toEqual({ nombre: 0, montant_cdf: 0, credits: [] });
  });

  it('sans crédit, la dette est à 0', () => {
    expect(detteCreditsEnCdf([], 2800, jour)).toEqual({ total_cdf: 0, echu_cdf: 0, a_venir_cdf: 0, prochaine_echeance_cdf: 0, derniere_echeance: null });
  });
});

describe('calculerCashFlowBancableMembre - fiabilité (aucun double comptage revenus/rétributions)', () => {
  it("n'accepte PAS les rétributions comme paramètre : seuls les revenus nets des livraisons comptent en encaissement", () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 8000 }],
      depenses_production: [],
      echeances_credits: [],
      taux_change: 2800,
    });
    // Si des rétributions réglaient cette même livraison, les ajouter ferait
    // 16000 - ce moteur ne les reçoit même pas en paramètre : aucun risque.
    expect(resultat.total_encaissements_cdf).toBe(8000);
  });

  it('détaille les décaissements PAR POSTE de dépense + échéances crédits', () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 10000 }],
      depenses_production: [
        { campagne: 'B', annee: 2026, poste: 'semences_plants', montant: 1000 },
        { campagne: 'B', annee: 2026, poste: 'engrais_amendements', montant: 1500 },
        { campagne: 'B', annee: 2026, poste: 'main_oeuvre', montant: 2000 },
      ],
      echeances_credits: [{ campagne: 'B', annee: 2026, montant: 500 }],
      taux_change: 2800,
    });
    const saison = resultat.par_saison[0];
    expect(saison.decaissements_detail_cdf['Semences / plants']).toBe(1000);
    expect(saison.decaissements_detail_cdf['Engrais / amendements']).toBe(1500);
    expect(saison.decaissements_detail_cdf["Main-d'œuvre"]).toBe(2000);
    expect(saison.decaissements_detail_cdf['Échéances crédits actifs']).toBe(500);
    expect(saison.total_decaissements_cdf).toBe(5000);
    expect(saison.cash_flow_net_cdf).toBe(5000);
  });

  it('range un poste inconnu sous "autres_charges"', () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [{ campagne: 'B', annee: 2026, montant: 1000 }],
      depenses_production: [{ campagne: 'B', annee: 2026, poste: 'poste_inconnu', montant: 300 }],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.par_saison[0].decaissements_detail_cdf['Autres charges']).toBe(300);
  });

  it('calcule la marge saisonnière (%) et ventile correctement sur plusieurs saisons', () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [
        { campagne: 'A', annee: 2025, montant: 10000 },
        { campagne: 'B', annee: 2026, montant: 20000 },
      ],
      depenses_production: [{ campagne: 'A', annee: 2025, poste: 'main_oeuvre', montant: 2000 }],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.par_saison).toHaveLength(2);
    const saisonA = resultat.par_saison.find(s => s.saison === '2025-A')!;
    expect(saisonA.marge_saisonniere_pct).toBe(80); // (10000-2000)/10000*100
    const saisonB = resultat.par_saison.find(s => s.saison === '2026-B')!;
    expect(saisonB.marge_saisonniere_pct).toBe(100); // aucune dépense
  });

  it('cumule et calcule la moyenne par saison en CDF/USD', () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [
        { campagne: 'A', annee: 2025, montant: 28000 },
        { campagne: 'B', annee: 2026, montant: 28000 },
      ],
      depenses_production: [],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.cash_flow_net_cumule_cdf).toBe(56000);
    expect(resultat.cash_flow_net_cumule_usd).toBe(20);
    expect(resultat.cash_flow_net_moyen_par_saison_cdf).toBe(28000);
    expect(resultat.cash_flow_net_moyen_par_saison_usd).toBe(10);
  });

  it('dérive la saison depuis `date` quand campagne/annee explicites sont absentes', () => {
    const resultat = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [{ date: '2026-07-10', montant: 5000 }],
      depenses_production: [],
      echeances_credits: [],
      taux_change: 2800,
    });
    expect(resultat.par_saison[0].campagne).toBe('C');
    expect(resultat.par_saison[0].annee).toBe(2026);
  });
});

describe('calculerCashFlowBancableCooperative', () => {
  it('additionne ventes nettes + adhésions, détaille rétributions/pénalités/échéances', () => {
    const resultat = calculerCashFlowBancableCooperative({
      ventes_nettes: [{ campagne: 'B', annee: 2026, montant: 50000 }],
      adhesions: [{ campagne: 'B', annee: 2026, montant: 5000 }],
      retributions_versees: [{ campagne: 'B', annee: 2026, montant: 20000 }],
      penalites: [{ campagne: 'B', annee: 2026, montant: 2000 }],
      echeances_credits: [{ campagne: 'B', annee: 2026, montant: 8000 }],
      taux_change: 2800,
    });
    const saison = resultat.par_saison[0];
    expect(saison.encaissements_cdf).toBe(55000);
    expect(saison.decaissements_detail_cdf['Rétributions versées aux membres']).toBe(20000);
    expect(saison.decaissements_detail_cdf['Pénalités qualité/quantité']).toBe(2000);
    expect(saison.decaissements_detail_cdf['Échéances crédits actifs']).toBe(8000);
    expect(saison.cash_flow_net_cdf).toBe(25000);
  });
});

describe('calculerDSCRBancable - seuils bancaires dédiés', () => {
  it('calcule échéance/saison sur ~4 mois/saison et classe solide/modéré/tendu', () => {
    const solide = calculerDSCRBancable({ cash_flow_net_moyen_par_saison: 6000, montant_credit_demande: 4000, periode_remboursement_mois: 4 });
    expect(solide.dscr).toBe(1.5);
    expect(solide.niveau).toBe('solide');

    const modere = calculerDSCRBancable({ cash_flow_net_moyen_par_saison: 4400, montant_credit_demande: 4000, periode_remboursement_mois: 4 });
    expect(modere.dscr).toBe(1.1);
    expect(modere.niveau).toBe('modere');

    const tendu = calculerDSCRBancable({ cash_flow_net_moyen_par_saison: 2000, montant_credit_demande: 4000, periode_remboursement_mois: 4 });
    expect(tendu.dscr).toBe(0.5);
    expect(tendu.niveau).toBe('tendu');
  });

  it('répartit l\'échéance sur plusieurs saisons quand la période de remboursement est plus longue', () => {
    const r = calculerDSCRBancable({ cash_flow_net_moyen_par_saison: 2000, montant_credit_demande: 8000, periode_remboursement_mois: 16 });
    // 16 mois / 4 = 4 saisons => échéance/saison = 8000/4 = 2000 => dscr=1.
    expect(r.echeance_par_saison_cdf).toBe(2000);
    expect(r.dscr).toBe(1);
    expect(r.niveau).toBe('tendu');
  });

  it('traite un cash flow négatif comme 0 et reste "tendu" sans montant/période', () => {
    expect(calculerDSCRBancable({ cash_flow_net_moyen_par_saison: -1000, montant_credit_demande: 4000, periode_remboursement_mois: 4 }).dscr).toBe(0);
    expect(calculerDSCRBancable({ cash_flow_net_moyen_par_saison: 5000, montant_credit_demande: 0, periode_remboursement_mois: 4 }).niveau).toBe('tendu');
  });
});

describe('calculerCashFlowBancableMembre - ordre des saisons', () => {
  it("trie les saisons dans l'ordre agricole B, C puis A (pas alphabétique)", () => {
    const r = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [
        { date: '2025-10-01', montant: 100 }, // A 2025
        { date: '2025-03-01', montant: 100 }, // B 2025
        { date: '2025-07-15', montant: 100 }, // C 2025
      ],
      depenses_production: [], echeances_credits: [], taux_change: 2800,
    });
    expect(r.par_saison.map(s => s.saison)).toEqual(['2025-B', '2025-C', '2025-A']);
  });
});

describe('calculerCashFlowBancableMembre - dates de livraison', () => {
  it('range les livraisons par saison quel que soit le format de date (JJ-MM-AAAA ou AAAA-MM-JJ)', () => {
    const r = calculerCashFlowBancableMembre({
      revenus_approvisionnement: [
        { date: '15-03-2024', montant: 1000 },
        { date: '2024-04-20', montant: 2000 },
        { date: '2024-10-05', montant: 500 },
      ],
      depenses_production: [{ campagne: 'B', annee: 2024, poste: 'semences_plants', montant: 1200 }],
      echeances_credits: [],
      taux_change: 2800,
    })
    expect(r.par_saison.map((s) => s.saison)).toEqual(['2024-B', '2024-A'])
    expect(r.par_saison[0].encaissements_cdf).toBe(3000)
    expect(r.par_saison[0].cash_flow_net_cdf).toBe(1800)
  })
})
