import { validerFraisTransfert, calculerPrixEcommerce, estConfigure } from '../helper.fraistransfert';

describe('validerFraisTransfert', () => {
  it('rejette un montant absent/NaN', () => {
    expect(validerFraisTransfert({ montant_cdf: undefined as any }).autorise).toBe(false);
    expect(validerFraisTransfert({ montant_cdf: NaN }).autorise).toBe(false);
  });

  it('rejette un montant négatif', () => {
    expect(validerFraisTransfert({ montant_cdf: -100 }).autorise).toBe(false);
  });

  it('autorise 0 (coopérative proche de l\'entrepôt)', () => {
    expect(validerFraisTransfert({ montant_cdf: 0 }).autorise).toBe(true);
  });

  it('autorise un montant positif', () => {
    expect(validerFraisTransfert({ montant_cdf: 500 }).autorise).toBe(true);
  });
});

describe('calculerPrixEcommerce', () => {
  it('additionne prix coopérative + frais de transfert', () => {
    expect(calculerPrixEcommerce({ prix_cooperative: 1000, frais_transfert: 200 })).toBe(1200);
  });

  it('gère un frais de transfert absent (non configuré) comme 0', () => {
    expect(calculerPrixEcommerce({ prix_cooperative: 1000, frais_transfert: null })).toBe(1000);
    expect(calculerPrixEcommerce({ prix_cooperative: 1000, frais_transfert: undefined })).toBe(1000);
  });
});

describe('estConfigure', () => {
  it('reflète directement la présence de la ligne', () => {
    expect(estConfigure({ ligneExistante: true })).toBe(true);
    expect(estConfigure({ ligneExistante: false })).toBe(false);
  });
});
