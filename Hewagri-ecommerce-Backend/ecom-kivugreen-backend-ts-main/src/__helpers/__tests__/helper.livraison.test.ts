import { modeLivraisonValide, resoudrePrixLivraison, peutConfirmerRemise, peutConfirmerOuverture } from '../helper.livraison';

describe('modeLivraisonValide', () => {
  it.each(['entrepot', 'proximite', 'domicile'])('accepte le mode %s', (m) => {
    expect(modeLivraisonValide(m)).toBe(true);
  });

  it('rejette un mode inconnu', () => {
    expect(modeLivraisonValide('ailleurs')).toBe(false);
  });
});

describe('resoudrePrixLivraison', () => {
  it('priorise le prix saisi quand fourni (même 0)', () => {
    expect(resoudrePrixLivraison({ prix_saisi: 0, prix_configure: 5000 })).toBe(0);
    expect(resoudrePrixLivraison({ prix_saisi: 3000, prix_configure: 5000 })).toBe(3000);
  });

  it('retombe sur le prix configuré si rien de saisi', () => {
    expect(resoudrePrixLivraison({ prix_configure: 5000 })).toBe(5000);
  });

  it('retourne 0 si ni saisi ni configuré', () => {
    expect(resoudrePrixLivraison({})).toBe(0);
  });
});

describe('peutConfirmerRemise', () => {
  it("refuse si le statut n'est pas 'en_attente'", () => {
    const d = peutConfirmerRemise({ statut: 'remise', code_saisi: 'X', code_attendu: 'X' });
    expect(d.autorise).toBe(false);
  });

  it('refuse un code incorrect (antifraude)', () => {
    const d = peutConfirmerRemise({ statut: 'en_attente', code_saisi: 'MAUVAIS', code_attendu: 'BON' });
    expect(d.autorise).toBe(false);
  });

  it('autorise avec le bon code depuis en_attente', () => {
    const d = peutConfirmerRemise({ statut: 'en_attente', code_saisi: 'BON', code_attendu: 'BON' });
    expect(d.autorise).toBe(true);
  });
});

describe('peutConfirmerOuverture', () => {
  it("refuse tant que la livraison n'a pas été remise", () => {
    const d = peutConfirmerOuverture({ statut: 'en_attente', code_saisi: 'BON', code_attendu: 'BON' });
    expect(d.autorise).toBe(false);
  });

  it('refuse un code incorrect même après remise', () => {
    const d = peutConfirmerOuverture({ statut: 'remise', code_saisi: 'X', code_attendu: 'BON' });
    expect(d.autorise).toBe(false);
  });

  it('autorise avec le bon code depuis remise', () => {
    const d = peutConfirmerOuverture({ statut: 'remise', code_saisi: 'BON', code_attendu: 'BON' });
    expect(d.autorise).toBe(true);
  });
});
