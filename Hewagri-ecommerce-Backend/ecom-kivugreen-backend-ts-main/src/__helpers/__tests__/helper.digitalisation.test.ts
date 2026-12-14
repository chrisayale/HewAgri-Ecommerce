import { calculerIndiceDigitalisation } from '../helper.digitalisation';

const profilComplet = {
  mobile_money: [{ operateur: 'Orange Money', numero: '1', nom_compte: 'x' }],
  comite_gestion: [{ nom: 'A', role: 'Président' }],
  cultures_cultivees: ['Café'],
  a_parcelles_communautaires: false,
  frais_adhesion_montant: 5000,
  taux_commission_vente: 10,
};

describe('calculerIndiceDigitalisation', () => {
  it('plafonne les 60 pts membres à 60 même si + de membres réels que déclarés', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 15, profil: {}, a_approvisionnements: false, a_commandes: false });
    expect(r.ratio_membres_pct).toBe(100);
    expect(r.score_membres).toBe(60);
  });

  it('calcule le ratio proportionnellement en-dessous de 100%', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 20, membres_reels: 5, profil: {}, a_approvisionnements: false, a_commandes: false });
    expect(r.ratio_membres_pct).toBe(25);
    expect(r.score_membres).toBe(15); // 25% de 60
  });

  it('renvoie 0 pt (jamais NaN) quand aucun effectif n\'est déclaré', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 0, membres_reels: 3, profil: {}, a_approvisionnements: false, a_commandes: false });
    expect(r.ratio_membres_pct).toBeNull();
    expect(r.score_membres).toBe(0);
  });

  it('gère aussi membres_declares null/undefined comme 0 déclaré', () => {
    expect(calculerIndiceDigitalisation({ membres_declares: null, membres_reels: 3, profil: {}, a_approvisionnements: false, a_commandes: false }).score_membres).toBe(0);
    expect(calculerIndiceDigitalisation({ membres_declares: undefined, membres_reels: 3, profil: {}, a_approvisionnements: false, a_commandes: false }).score_membres).toBe(0);
  });

  it('attribue les 20 pts de complétude quand les 5 critères sont satisfaits', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 10, profil: profilComplet, a_approvisionnements: false, a_commandes: false });
    expect(r.score_completude).toBe(20);
    expect(r.completude).toEqual({ paiements: true, comite_gestion: true, cultures_cultivees: true, parcelles_communautaires: true, frais_adhesion_commission: true });
  });

it('un profil vide ne marque que le critère "parcelles" (trivialement satisfait en l\'absence de déclaration)', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 10, profil: {}, a_approvisionnements: false, a_commandes: false });
    expect(r.completude).toEqual({ paiements: false, comite_gestion: false, cultures_cultivees: false, parcelles_communautaires: true, frais_adhesion_commission: false });
    expect(r.score_completude).toBe(4); // 1/5 critères x 20 pts
  });

  it('les parcelles communautaires ne pénalisent pas une coopérative qui n\'en déclare pas', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 1, membres_reels: 1, profil: { a_parcelles_communautaires: false }, a_approvisionnements: false, a_commandes: false });
    expect(r.completude.parcelles_communautaires).toBe(true);
  });

  it('pénalise des parcelles communautaires déclarées mais non renseignées', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 1, membres_reels: 1, profil: { a_parcelles_communautaires: true, parcelles_communautaires: [] }, a_approvisionnements: false, a_commandes: false });
    expect(r.completude.parcelles_communautaires).toBe(false);
  });

  it('attribue les 20 pts d\'activité quand approvisionnements ET commandes existent', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 10, profil: {}, a_approvisionnements: true, a_commandes: true });
    expect(r.score_activite).toBe(20);
  });

  it('attribue 10 pts (la moitié) quand un seul des 2 critères d\'activité est satisfait', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 10, profil: {}, a_approvisionnements: true, a_commandes: false });
    expect(r.score_activite).toBe(10);
  });

  it('calcule un score total = somme des 3 composantes, max 100', () => {
    const r = calculerIndiceDigitalisation({ membres_declares: 10, membres_reels: 10, profil: profilComplet, a_approvisionnements: true, a_commandes: true });
    expect(r.score_total).toBe(100);
  });
});
