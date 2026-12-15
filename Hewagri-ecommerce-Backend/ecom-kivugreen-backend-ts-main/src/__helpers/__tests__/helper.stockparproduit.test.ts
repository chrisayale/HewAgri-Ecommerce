import { regrouperLotsParProduit } from '../helper.stockparproduit';

describe('helper.stockparproduit - regrouperLotsParProduit', () => {
    const lots = [
        { id: 1, qte: 100, date_entree: '2025-01-10', date_expiration: '2025-06-01', campagne: 'A', annee: 2025 },
        { id: 2, qte: 50, date_entree: '2025-03-01', date_expiration: '2025-04-01', campagne: 'B', annee: 2025 },
        { id: 3, qte: 0, date_entree: '2025-02-01', date_expiration: '2025-05-01', campagne: 'A', annee: 2025 }, // épuisé, exclu
    ];

    it('additionne la quantité totale disponible en excluant les lots épuisés', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 1 });
        expect(r.qte_totale_disponible).toBe(150);
        expect(r.lots.length).toBe(2);
    });

    it('convertit en équivalence kg via le facteur unité', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 0.5 });
        expect(r.qte_totale_disponible_kg).toBe(75);
    });

    it('FIFO : le lot prioritaire est le plus ANCIEN (date_entree)', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 1 });
        expect(r.lot_prioritaire?.id).toBe(1); // 2025-01-10, le plus ancien
    });

    it('FEFO : le lot prioritaire est celui qui EXPIRE le plus tôt', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FEFO', equival_kgs: 1 });
        expect(r.lot_prioritaire?.id).toBe(2); // expire 2025-04-01, le plus proche
    });

    it('lot_prioritaire=null si aucun lot disponible', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots: [lots[2]], methode: 'FIFO', equival_kgs: 1 });
        expect(r.lot_prioritaire).toBeNull();
        expect(r.qte_totale_disponible).toBe(0);
    });
});

import { reconstituerQteRestante, indicateursProduitStock } from '../helper.stockparproduit';
import { toTime } from '../helper.stockallocation';

describe('toTime - dates JJ-MM-AAAA du POS', () => {
  it('lit 02-12-2026 comme le 2 décembre (et non le 12 février)', () => {
    expect(new Date(toTime('02-12-2026') as number).getMonth()).toBe(11);
    expect(toTime('2026-12-02T10:00:00Z')).toBe(new Date('2026-12-02T10:00:00Z').getTime());
    expect(toTime('pas une date')).toBeNull();
  });
});

describe('reconstituerQteRestante', () => {
  const lots = [
    { id: 1, qte: 100, date_entree: '01-01-2025' },
    { id: 2, qte: 100, date_entree: '01-03-2025' },
    { id: 3, qte: 100, date_entree: '01-06-2025' },
  ];
  it('place le stock réel dans les lots les plus récents (FIFO : les anciens sont sortis en premier)', () => {
    expect(reconstituerQteRestante(lots, 150)).toEqual({ 3: 100, 2: 50, 1: 0 });
  });
  it('ne dépasse jamais la quantité d’entrée d’un lot', () => {
    expect(reconstituerQteRestante(lots, 1000)).toEqual({ 1: 100, 2: 100, 3: 100 });
  });
  it('sans stock agrégé connu, garde la quantité d’entrée', () => {
    expect(reconstituerQteRestante(lots, null)).toEqual({ 1: 100, 2: 100, 3: 100 });
  });
});

describe('indicateursProduitStock', () => {
  const aujourdhui = new Date(2026, 11, 15);
  it('statut rupture / critique / ok selon le seuil', () => {
    expect(indicateursProduitStock({ lots: [], qte_disponible: 0, aujourdhui }).statut).toBe('rupture');
    expect(indicateursProduitStock({ lots: [], qte_disponible: 5, qte_critique: 10, aujourdhui }).statut).toBe('critique');
    expect(indicateursProduitStock({ lots: [], qte_disponible: 50, qte_critique: 10, aujourdhui }).statut).toBe('ok');
  });
  it('valorise au coût, mesure l’âge, les péremptions et l’écart au stock agrégé', () => {
    const r = indicateursProduitStock({
      lots: [
        { qte: 10, date_entree: '05-12-2026', date_expiration: '10-12-2026' },
        { qte: 20, date_entree: '13-12-2026', date_expiration: '18-12-2026' },
      ],
      qte_disponible: 30, cout_unitaire: 1500, stock_agrege: 35, aujourdhui,
    });
    expect(r).toMatchObject({ valeur_stock: 45000, age_plus_ancien_jours: 10, lots_perimes: 1, lots_a_peremption_proche: 1, ecart_stock_agrege: 5 });
    expect(indicateursProduitStock({ lots: [], qte_disponible: 3, aujourdhui }).valeur_stock).toBeNull();
  });
});
