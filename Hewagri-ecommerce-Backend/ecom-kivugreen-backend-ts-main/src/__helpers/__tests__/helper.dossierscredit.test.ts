import { mapCreditsAnterieurs, determinerSaison, agregerSaisonsMembre, agregerSaisonsCooperative, calculerCompositionCooperative, calculerTauxRemboursementInterne, appliquerCompletion, verifierCompletudeGeneration, calculerStatistiquesTelephone } from '../helper.dossierscredit';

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
  it('compte hommes/femmes et calcule leur % (sexe === "M"/"F" exactement)', () => {
    expect(calculerCompositionCooperative([{ sexe: 'F' }, { sexe: 'M' }, { sexe: 'F' }])).toEqual({
      membres_actifs: 3, hommes: 1, femmes: 2, non_renseigne: 0, pourcentage_hommes: 33.3, pourcentage_femmes: 66.7,
    });
  });

  it('renvoie null (pas 0) quand il n\'y a aucun membre', () => {
    expect(calculerCompositionCooperative([])).toEqual({
      membres_actifs: 0, hommes: 0, femmes: 0, non_renseigne: 0, pourcentage_hommes: null, pourcentage_femmes: null,
    });
  });

  it('isole les membres au genre non renseigné du dénominateur des pourcentages', () => {
    // 2 renseignés (1H/1F) + 2 non renseignés (null, valeur inattendue) -
    // le % doit rester 50/50 sur les seuls renseignés, pas 25/25 sur les 4.
    expect(calculerCompositionCooperative([{ sexe: 'M' }, { sexe: 'F' }, { sexe: null }, { sexe: 'Autre' }])).toEqual({
      membres_actifs: 4, hommes: 1, femmes: 1, non_renseigne: 2, pourcentage_hommes: 50, pourcentage_femmes: 50,
    });
  });

  it('renvoie null quand aucun membre n\'a de genre renseigné', () => {
    expect(calculerCompositionCooperative([{ sexe: null }, { sexe: undefined }])).toEqual({
      membres_actifs: 2, hommes: 0, femmes: 0, non_renseigne: 2, pourcentage_hommes: null, pourcentage_femmes: null,
    });
  });
});

describe('calculerStatistiquesTelephone (membres sans téléphone personnel)', () => {
  it('compte avec/sans téléphone et calcule leur %', () => {
    expect(calculerStatistiquesTelephone([{ a_telephone: true }, { a_telephone: false }, { a_telephone: true }, { a_telephone: false }])).toEqual({
      total: 4, avec_telephone: 2, sans_telephone: 2, pourcentage_avec_telephone: 50, pourcentage_sans_telephone: 50,
    });
  });

  it('renvoie null quand il n\'y a aucun membre', () => {
    expect(calculerStatistiquesTelephone([])).toEqual({
      total: 0, avec_telephone: 0, sans_telephone: 0, pourcentage_avec_telephone: null, pourcentage_sans_telephone: null,
    });
  });

  it('compte tout le monde "avec téléphone" par défaut (a_telephone non explicitement false)', () => {
    expect(calculerStatistiquesTelephone([{}, { a_telephone: true }])).toEqual({
      total: 2, avec_telephone: 2, sans_telephone: 0, pourcentage_avec_telephone: 100, pourcentage_sans_telephone: 0,
    });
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

describe('appliquerCompletion', () => {
  const brouillon = {
    type: 'membre', reference: 'X', saisons: [{ code: 'A' }],
    demande: {}, garanties: [], institution: null, demandeur: { membre_depuis: '2019-01-01' },
    demo: false, _a_completer: ['demande.montant_cdf', 'institution'],
  };

  it('fusionne demande (merge) et remplace les listes (garanties, etc.)', () => {
    const out = appliquerCompletion(brouillon, {
      demande: { montant_cdf: 500000, echeances: ['2026-06-01'] },
      garanties: [{ pourcentage_credit: 0.5 }],
      institution: 'Banque X',
    });
    expect(out.demande).toEqual({ montant_cdf: 500000, echeances: ['2026-06-01'] });
    expect(out.garanties).toEqual([{ pourcentage_credit: 0.5 }]);
    expect(out.institution).toBe('Banque X');
  });

  it('retire _a_completer du résultat', () => {
    expect(appliquerCompletion(brouillon, {})._a_completer).toBeUndefined();
  });

  it('force toujours demo=false, même si la complétion tente de l\'activer', () => {
    const out = appliquerCompletion(brouillon, { demo: true } as any);
    expect(out.demo).toBe(false);
  });

  it('fusionne (merge, pas remplace) les sous-objets cooperative/pieces_disponibles', () => {
    const b = { ...brouillon, type: 'cooperative', cooperative: { cooperative: 'Coop X', membres_actifs: 5 } };
    const out = appliquerCompletion(b, { cooperative: { date_creation: '2015-01-01' } });
    expect(out.cooperative).toEqual({ cooperative: 'Coop X', membres_actifs: 5, date_creation: '2015-01-01' });
  });

  it('applique l\'URL de vérification par défaut (3e argument) si le dossier n\'en a pas déjà une', () => {
    const out = appliquerCompletion(brouillon, {}, 'https://api.kivugreen.cd/api/credits/dossier/verifier');
    expect(out.url_verification).toBe('https://api.kivugreen.cd/api/credits/dossier/verifier');
  });

  it('ne force pas l\'URL de vérification si la complétion en fournit déjà une', () => {
    const out = appliquerCompletion(brouillon, { url_verification: 'https://autre.cd/verifier' }, 'https://defaut.cd/verifier');
    expect(out.url_verification).toBe('https://autre.cd/verifier');
  });

  it('laisse url_verification absent si aucune URL par défaut n\'est configurée', () => {
    expect(appliquerCompletion(brouillon, {}).url_verification).toBeUndefined();
  });
});

describe('verifierCompletudeGeneration (miroir de analyse.py _valider)', () => {
  const complet = {
    type: 'membre', reference: 'X', date_emission: '2026-01-01',
    saisons: [{ code: 'A', annee: 2025, ventes_cdf: 1000 }],
    demande: { montant_cdf: 500000, echeances: ['2026-06-01'] },
    demandeur: { membre_depuis: '2019-01-01' },
  };

  it('ne retourne aucune erreur sur un dossier complet (membre)', () => {
    expect(verifierCompletudeGeneration(complet)).toEqual([]);
  });

  it('ne retourne aucune erreur sur un dossier complet (coopérative)', () => {
    const coop = { ...complet, type: 'cooperative', cooperative: { date_creation: '2015-01-01' } };
    expect(verifierCompletudeGeneration(coop)).toEqual([]);
  });

  it('signale demande.montant_cdf manquant', () => {
    const d = { ...complet, demande: { echeances: ['2026-06-01'] } };
    expect(verifierCompletudeGeneration(d).some(e => e.includes("demande.montant_cdf"))).toBe(true);
  });

  it('signale demande.echeances vide', () => {
    const d = { ...complet, demande: { montant_cdf: 500000, echeances: [] } };
    expect(verifierCompletudeGeneration(d).some(e => e.includes("echeances"))).toBe(true);
  });

  it('signale saisons vide', () => {
    const d = { ...complet, saisons: [] };
    expect(verifierCompletudeGeneration(d).some(e => e.includes("saisons"))).toBe(true);
  });

  it('signale demandeur.membre_depuis manquant (profil membre)', () => {
    const d = { ...complet, demandeur: {} };
    expect(verifierCompletudeGeneration(d).some(e => e.includes("demandeur.membre_depuis"))).toBe(true);
  });

  it('signale cooperative.date_creation manquant (profil cooperative)', () => {
    const d = { ...complet, type: 'cooperative', cooperative: {} };
    expect(verifierCompletudeGeneration(d).some(e => e.includes("cooperative.date_creation"))).toBe(true);
  });

  it('cumule plusieurs erreurs en un seul appel', () => {
    const d = { type: 'membre', saisons: [] };
    const erreurs = verifierCompletudeGeneration(d);
    expect(erreurs.length).toBeGreaterThan(1);
  });
});
