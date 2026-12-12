import { trierLots, allouerStock, LotStock } from '../helper.stockallocation';

describe('trierLots - FIFO', () => {
  it('trie du plus ancien (date_entree) au plus récent', () => {
    const lots: LotStock[] = [
      { id: 1, qte: 10, date_entree: '2025-03-01' },
      { id: 2, qte: 10, date_entree: '2025-01-01' },
      { id: 3, qte: 10, date_entree: '2025-02-01' },
    ];

    expect(trierLots(lots, 'FIFO').map(l => l.id)).toEqual([2, 3, 1]);
  });

  it('un lot sans date_entree connue est traité en dernier (jamais vidé par prudence)', () => {
    const lots: LotStock[] = [
      { id: 1, qte: 10, date_entree: null },
      { id: 2, qte: 10, date_entree: '2025-01-01' },
    ];

    expect(trierLots(lots, 'FIFO').map(l => l.id)).toEqual([2, 1]);
  });
});

describe('trierLots - FEFO', () => {
  it('trie par expiration la plus proche d\'abord', () => {
    const lots: LotStock[] = [
      { id: 1, qte: 10, date_entree: '2025-01-01', date_expiration: '2025-06-01' },
      { id: 2, qte: 10, date_entree: '2025-01-01', date_expiration: '2025-04-01' },
      { id: 3, qte: 10, date_entree: '2025-01-01', date_expiration: '2025-05-01' },
    ];

    expect(trierLots(lots, 'FEFO').map(l => l.id)).toEqual([2, 3, 1]);
  });

  it('un lot sans date d\'expiration connue passe après tous les lots qui en ont une (gestion sûre)', () => {
    const lots: LotStock[] = [
      { id: 1, qte: 10, date_entree: '2025-01-01', date_expiration: null },
      { id: 2, qte: 10, date_entree: '2025-01-01', date_expiration: '2025-04-01' },
    ];

    expect(trierLots(lots, 'FEFO').map(l => l.id)).toEqual([2, 1]);
  });

  it('entre deux lots sans expiration, retombe sur FIFO (date_entree)', () => {
    const lots: LotStock[] = [
      { id: 1, qte: 10, date_entree: '2025-03-01', date_expiration: null },
      { id: 2, qte: 10, date_entree: '2025-01-01', date_expiration: null },
    ];

    expect(trierLots(lots, 'FEFO').map(l => l.id)).toEqual([2, 1]);
  });
});

describe('allouerStock', () => {
  const lots: LotStock[] = [
    { id: 1, qte: 5, date_entree: '2025-03-01', date_expiration: '2025-06-01' },
    { id: 2, qte: 8, date_entree: '2025-01-01', date_expiration: '2025-04-01' },
    { id: 3, qte: 3, date_entree: '2025-02-01', date_expiration: '2025-05-01' },
  ];

  it('FIFO : consomme le lot le plus anciennement entré en premier', () => {
    const { allocations, reste } = allouerStock(lots, 10, 'FIFO');

    expect(allocations).toEqual([
      { lot: lots[1], qte_allouee: 8 }, // entré 2025-01-01
      { lot: lots[2], qte_allouee: 2 }, // entré 2025-02-01, partiel
    ]);
    expect(reste).toBe(0);
  });

  it('FEFO : consomme le lot qui expire le plus tôt en premier', () => {
    const { allocations, reste } = allouerStock(lots, 10, 'FEFO');

    expect(allocations).toEqual([
      { lot: lots[1], qte_allouee: 8 }, // expire 2025-04-01
      { lot: lots[2], qte_allouee: 2 }, // expire 2025-05-01, partiel
    ]);
    expect(reste).toBe(0);
  });

  it('signale le reste non couvert si la demande dépasse le stock total', () => {
    const { allocations, reste } = allouerStock(lots, 100, 'FIFO');

    expect(allocations.reduce((s, a) => s + a.qte_allouee, 0)).toBe(16);
    expect(reste).toBe(84);
  });

  it('ignore les lots à quantité nulle ou négative', () => {
    const avecLotVide: LotStock[] = [...lots, { id: 4, qte: 0, date_entree: '2024-01-01' }];
    const { allocations } = allouerStock(avecLotVide, 16, 'FIFO');

    expect(allocations.some(a => a.lot.id === 4)).toBe(false);
  });
});
