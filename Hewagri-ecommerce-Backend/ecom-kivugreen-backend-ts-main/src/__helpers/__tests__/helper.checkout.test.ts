import { adresseLivraisonRequise, analyserTelephoneMobileMoney, calculerFraisLivraisonCdf, lieuxLivraison } from '../helper.checkout';

describe('calculerFraisLivraisonCdf', () => {
  it('additionne le tarif de la méthode et le supplément de modalité', () => {
    expect(calculerFraisLivraisonCdf({ frais_methode: 5000, frais_modalite: 0 })).toBe(5000);
    expect(calculerFraisLivraisonCdf({ frais_methode: '5000', frais_modalite: '1500' })).toBe(6500);
  });

  it('ignore les valeurs absentes, négatives ou non numériques', () => {
    expect(calculerFraisLivraisonCdf({ frais_methode: null, frais_modalite: undefined })).toBe(0);
    expect(calculerFraisLivraisonCdf({ frais_methode: -10, frais_modalite: 'abc' })).toBe(0);
  });
});

describe('adresseLivraisonRequise', () => {
  it('exige une adresse pour la modalité domicile', () => {
    expect(adresseLivraisonRequise({ mode_livraison: 'domicile', type_livraison: 1 })).toBe(true);
  });

  it('exige une adresse pour la méthode 4, en nombre ou en texte', () => {
    expect(adresseLivraisonRequise({ mode_livraison: 'entrepot', type_livraison: 4 })).toBe(true);
    expect(adresseLivraisonRequise({ mode_livraison: 'entrepot', type_livraison: '4' })).toBe(true);
  });

  it("n'en exige pas pour un retrait en entrepôt ou proximité", () => {
    expect(adresseLivraisonRequise({ mode_livraison: 'entrepot', type_livraison: 1 })).toBe(false);
    expect(adresseLivraisonRequise({ mode_livraison: 'proximite', type_livraison: 5 })).toBe(false);
  });
});

describe('lieuxLivraison', () => {
  it('lit une liste, du JSON ou un texte, sans doublons', () => {
    expect(lieuxLivraison(['Goma', 'Bukavu', 'Goma'])).toEqual(['Goma', 'Bukavu']);
    expect(lieuxLivraison('["Kindu", "Kisangani", "Kisangani"]')).toEqual(['Kindu', 'Kisangani']);
    expect(lieuxLivraison('Beni, Butembo')).toEqual(['Beni', 'Butembo']);
    expect(lieuxLivraison(null)).toEqual([]);
  });
});

describe('analyserTelephoneMobileMoney', () => {
  it.each([
    ['0997000111', '0997000111', 'airtel'],
    ['+243 81 234 5678', '0812345678', 'vodacom'],
    ['243851234567', '0851234567', 'orange'],
    ['901234567', '0901234567', 'africell'],
  ])('accepte %s', (brut, normalise, operateur) => {
    expect(analyserTelephoneMobileMoney(brut)).toEqual({ valide: true, normalise, operateur });
  });

  it.each(['', '12345', '0997abc111', '0712345678', '+33612345678'])('rejette %s', (brut) => {
    const r = analyserTelephoneMobileMoney(brut);
    expect(r.valide).toBe(false);
    expect(r.motif).toBeTruthy();
  });
});
