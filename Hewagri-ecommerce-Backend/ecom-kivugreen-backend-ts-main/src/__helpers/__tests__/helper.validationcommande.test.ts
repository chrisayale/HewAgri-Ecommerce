import { validerLigneCommande } from '../helper.validationcommande';

describe('validerLigneCommande', () => {
  it('rejette une quantité commandée inférieure à qte_min_commande', () => {
    const r = validerLigneCommande({ qte: 2, qte_disponible: 100, qte_min_commande: 5 });
    expect(r.accepte).toBe(false);
    expect(r.motif).toMatch(/inférieure à la quantité minimum/);
  });

  it('accepte une quantité égale à qte_min_commande', () => {
    const r = validerLigneCommande({ qte: 5, qte_disponible: 100, qte_min_commande: 5 });
    expect(r.accepte).toBe(true);
  });

  it('retombe sur un minimum de 1 si qte_min_commande est absent', () => {
    const r = validerLigneCommande({ qte: 1, qte_disponible: 100 });
    expect(r.accepte).toBe(true);
  });

  it('rejette une quantité supérieure au stock disponible', () => {
    const r = validerLigneCommande({ qte: 150, qte_disponible: 100, qte_min_commande: 1 });
    expect(r.accepte).toBe(false);
    expect(r.motif).toMatch(/STORE:::100/);
  });

  it('accepte une quantité valide (>= min, <= disponible)', () => {
    const r = validerLigneCommande({ qte: 10, qte_disponible: 100, qte_min_commande: 5 });
    expect(r.accepte).toBe(true);
    expect(r.motif).toBeUndefined();
  });

  it('priorise le rejet pour quantité minimum même si le stock serait suffisant', () => {
    const r = validerLigneCommande({ qte: 3, qte_disponible: 100, qte_min_commande: 5 });
    expect(r.accepte).toBe(false);
    expect(r.motif).toMatch(/minimum/);
  });
});
