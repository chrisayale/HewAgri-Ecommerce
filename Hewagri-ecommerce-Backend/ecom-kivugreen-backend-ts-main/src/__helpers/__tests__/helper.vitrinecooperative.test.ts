import { agregerProduction, agregerVentes, calculerReputation } from '../helper.vitrinecooperative';

describe('agregerProduction', () => {
  it('additionne par produit et unité, convertit tonnes en kg, ignore sacs dans le total kg', () => {
    const r = agregerProduction([
      { produit: 'Maïs', unite: 'kg', qte: 500, date: '2026-03-01' },
      { produit: 'Maïs', unite: 'kg', qte: '250', date: '2026-01-15' },
      { produit: 'Café', unite: 'tonne', qte: 2, date: '2026-05-01' },
      { produit: 'Haricot', unite: 'sac', qte: 10 },
      { produit: 'Vide', unite: 'kg', qte: 0 },
    ]);
    expect(r.apports).toBe(4);
    expect(r.produits[0]).toMatchObject({ produit: 'Maïs', quantite: 750, apports: 2 });
    expect(r.total_kg).toBe(2750);
    expect(r.depuis).toBe(new Date('2026-01-15').toISOString());
  });
  it('sans apport : total null', () => {
    expect(agregerProduction([])).toEqual({ apports: 0, produits: [], total_kg: null, depuis: null });
  });
});

it('agregerVentes compte seulement les commandes livrées (state 4)', () => {
  expect(agregerVentes([
    { transaction: 'T1', qte: 5, state: 4, createdby: 1 }, { transaction: 'T1', qte: 3, state: 4, createdby: 1 },
    { transaction: 'T2', qte: 2, state: 4, createdby: 2 }, { transaction: 'T3', qte: 9, state: 1, createdby: 3 },
  ])).toEqual({ commandes_livrees: 2, clients_servis: 2, quantite_vendue: 10 });
});

describe('calculerReputation', () => {
  it('moins de 3 faits : « Nouvelle sur HewAgri », pas de note', () => {
    const r = calculerReputation({ preparations: [{ etape: 'acceptee' }], controles: [], credits: [], formalisation: 80 });
    expect(r).toMatchObject({ nouvelle: true, note: null, mention: 'Nouvelle sur HewAgri' });
  });
  it('pondère seulement les critères disponibles', () => {
    const r = calculerReputation({
      preparations: [{ etape: 'en_route' }, { etape: 'acceptee' }, { etape: 'prete_transfert' }, { etape: 'refusee' }],
      controles: [{ statut_conformite: 'conforme' }, { statut_conformite: 'conforme' }],
      credits: [], formalisation: null,
    });
    // commandes 75 % (40) + qualité 100 % (30) => 85.7 % => 4.3 / 5
    expect(r.note).toBe(4.3);
    expect(r.mention).toBe('Excellente réputation');
    expect(r.criteres.find((c) => c.code === 'credits')!.score).toBeNull();
  });
  it('les retards (pénalités) font baisser la fiabilité', () => {
    const sans = calculerReputation({ preparations: [{ etape: 'acceptee' }, { etape: 'acceptee' }, { etape: 'acceptee' }], controles: [], credits: [], formalisation: null });
    const avec = calculerReputation({ preparations: [{ etape: 'acceptee', penalite_appliquee: true }, { etape: 'acceptee' }, { etape: 'acceptee' }], controles: [], credits: [], formalisation: null });
    expect(sans.note).toBe(5);
    expect(avec.note!).toBeLessThan(5);
  });
});
