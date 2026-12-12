import { mapCreditsAnterieurs, determinerSaison, agregerSaisonsMembre, agregerSaisonsCooperative, calculerCompositionCooperative, calculerTauxRemboursementInterne } from '../helper.dossierscredit';

describe('mapCreditsAnterieurs (pont vers credits_anterieurs de kivugreen_rapport_credit)', () => {
  it('ignore les crédits non validés (status !== 1)', () => {
    const out = mapCreditsAnterieurs([
      { status: 0, statut_remboursement: 'en_cours', date_validation: '2025-01-01' },
      { status: 2, statut_remboursement: 'en_cours', date_validation: '2025-01-01' },
      { status: 3, statut_remboursement: 'en_cours', date_validation: '2025-01-01' },
    ]);
    expect(out).toEqual([]);
  });

  it('ignore un crédit validé dont le suivi de remboursement n\'a jamais été initialisé', () => {
    const out = mapCreditsAnterieurs([
      { status: 1, statut_remboursement: null, date_validation: '2025-01-01' },
    ]);
    expect(out).toEqual([]);
  });

  it('mappe statut et retard_max_jours tels quels, année depuis date_validation', () => {
    const out = mapCreditsAnterieurs([
      { status: 1, statut_remboursement: 'solde', retard_max_jours: 5, date_validation: '2024-03-15' },
    ]);
    expect(out).toEqual([{ annee: 2024, statut: 'solde', retard_max_jours: 5 }]);
  });

  it('retombe sur created_at si date_validation est absente', () => {
    const out = mapCreditsAnterieurs([
      { status: 1, statut_remboursement: 'defaut', created_at: '2022-07-01' },
    ]);
    expect(out[0].annee).toBe(2022);
  });

  it('retard_max_jours absent/null devient 0', () => {
    const out = mapCreditsAnterieurs([
      { status: 1, statut_remboursement: 'en_cours', date_validation: '2025-01-01', retard_max_jours: null },
    ]);
    expect(out[0].retard_max_jours).toBe(0);
  });

  it('trie par année croissante', () => {
    const out = mapCreditsAnterieurs([
      { status: 1, statut_remboursement: 'solde', date_validation: '2025-01-01' },
      { status: 1, statut_remboursement: 'solde', date_validation: '2022-01-01' },
      { status: 1, statut_remboursement: 'solde', date_validation: '2023-01-01' },
    ]);
    expect(out.map(c => c.annee)).toEqual([2022, 2023, 2025]);
  });
});

describe('determinerSaison (même convention que kivugreen_rapport/rendu.py)', () => {
  it('sept. à déc. = début de la saison A de cette année-là', () => {
    expect(determinerSaison(new Date(2025, 8, 15))).toEqual({ code: 'A', annee: 2025 }); // sept.
    expect(determinerSaison(new Date(2025, 11, 31))).toEqual({ code: 'A', annee: 2025 }); // déc.
  });

  it('janvier appartient encore à la saison A démarrée en septembre précédent', () => {
    expect(determinerSaison(new Date(2026, 0, 10))).toEqual({ code: 'A', annee: 2025 });
  });

  it('février à juin = saison B', () => {
    expect(determinerSaison(new Date(2025, 1, 1))).toEqual({ code: 'B', annee: 2025 });
    expect(determinerSaison(new Date(2025, 5, 30))).toEqual({ code: 'B', annee: 2025 });
  });

  it('juillet-août = saison C', () => {
    expect(determinerSaison(new Date(2025, 6, 1))).toEqual({ code: 'C', annee: 2025 });
    expect(determinerSaison(new Date(2025, 7, 31))).toEqual({ code: 'C', annee: 2025 });
  });
});

describe('agregerSaisonsMembre (jamais de montant fabriqué)', () => {
  it('additionne quantité et montant pour deux livraisons de la même saison', () => {
    const out = agregerSaisonsMembre([
      { date_production: '2025-09-05', qte: 100, montant_cdf: 50000 },
      { date_production: '2025-10-01', qte: 50, montant_cdf: 25000 },
    ]);
    expect(out).toEqual([{ code: 'A', annee: 2025, quantite_vendue_kg: 150, ventes_cdf: 75000, lignes_sans_prix: 0 }]);
  });

  it('une livraison sans prix connu compte dans la quantité mais pas dans ventes_cdf, et incrémente lignes_sans_prix', () => {
    const out = agregerSaisonsMembre([
      { date_production: '2025-09-05', qte: 100, montant_cdf: null },
    ]);
    expect(out).toEqual([{ code: 'A', annee: 2025, quantite_vendue_kg: 100, ventes_cdf: null, lignes_sans_prix: 1 }]);
  });

  it('mélange prix connu/inconnu sur la même saison : ventes_cdf ne compte que les lignes connues', () => {
    const out = agregerSaisonsMembre([
      { date_production: '2025-09-05', qte: 100, montant_cdf: 50000 },
      { date_production: '2025-09-20', qte: 30, montant_cdf: null },
    ]);
    expect(out[0]).toEqual({ code: 'A', annee: 2025, quantite_vendue_kg: 130, ventes_cdf: 50000, lignes_sans_prix: 1 });
  });

  it('sépare correctement deux saisons différentes', () => {
    const out = agregerSaisonsMembre([
      { date_production: '2025-09-05', qte: 100, montant_cdf: 1000 },
      { date_production: '2025-03-05', qte: 60, montant_cdf: 2000 },
    ]);
    expect(out).toEqual([
      { code: 'A', annee: 2025, quantite_vendue_kg: 100, ventes_cdf: 1000, lignes_sans_prix: 0 },
      { code: 'B', annee: 2025, quantite_vendue_kg: 60, ventes_cdf: 2000, lignes_sans_prix: 0 },
    ]);
  });
});

describe('calculerCompositionCooperative', () => {
  it('compte les membres et les femmes (sexe === "F" exactement)', () => {
    expect(calculerCompositionCooperative([{ sexe: 'F' }, { sexe: 'M' }, { sexe: 'F' }])).toEqual({
      membres_actifs: 3, femmes: 2, pourcentage_femmes: 66.7,
    });
  });

  it('renvoie null (pas 0) quand il n\'y a aucun membre', () => {
    expect(calculerCompositionCooperative([])).toEqual({ membres_actifs: 0, femmes: 0, pourcentage_femmes: null });
  });
});

describe('calculerTauxRemboursementInterne (jamais 0% fabriqué sans historique)', () => {
  it('ignore les crédits encore en_cours (pas clôturés)', () => {
    expect(calculerTauxRemboursementInterne([
      { statut_remboursement: 'solde' },
      { statut_remboursement: 'en_cours' },
    ])).toBe(100);
  });

  it('calcule le % de soldés parmi les clôturés (soldé + défaut)', () => {
    expect(calculerTauxRemboursementInterne([
      { statut_remboursement: 'solde' },
      { statut_remboursement: 'solde' },
      { statut_remboursement: 'defaut' },
    ])).toBe(66.7);
  });

  it('renvoie null quand aucun crédit n\'est encore clôturé', () => {
    expect(calculerTauxRemboursementInterne([{ statut_remboursement: 'en_cours' }])).toBeNull();
    expect(calculerTauxRemboursementInterne([])).toBeNull();
  });
});

describe('agregerSaisonsCooperative (prix réel figé par commande, aucune incertitude à signaler)', () => {
  it('additionne les ventes et calcule le % livré (state=4) en valeur, par saison', () => {
    const out = agregerSaisonsCooperative([
      { date: '2025-09-05', prix_total: 1000, state: 4 }, // livrée
      { date: '2025-09-20', prix_total: 500, state: 2 },  // en livraison, pas encore verifiée
    ]);
    expect(out).toEqual([{ code: 'A', annee: 2025, ventes_cdf: 1500, ventes_verifiees_pct: 66.7 }]);
  });

  it('0% (pas null) quand aucune commande de la saison n\'est livrée', () => {
    const out = agregerSaisonsCooperative([{ date: '2025-09-05', prix_total: 1000, state: 0 }]);
    expect(out[0].ventes_verifiees_pct).toBe(0);
  });

  it('sépare les saisons comme pour un membre', () => {
    const out = agregerSaisonsCooperative([
      { date: '2025-09-05', prix_total: 100, state: 4 },
      { date: '2025-03-05', prix_total: 200, state: 4 },
    ]);
    expect(out.map(s => s.code)).toEqual(['A', 'B']);
  });
});
