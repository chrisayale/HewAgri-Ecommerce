import { calculerTransport, modalitesDisponibles, poidsLigneKg, serviceDessertZone, ZoneTarif } from '../helper.transport';
import { saisonAgricole, statutCommande, syntheseProduction } from '../helper.production';

const goma: ZoneTarif = {
  id: 1, ville: 'Goma', est_entrepot: true, nom_entrepot: 'Entrepôt de Goma', prix_kg: 50,
  forfait_entrepot: 0, forfait_proximite: 2000, forfait_domicile: 5000, delai_min_jours: 1, delai_max_jours: 2, actif: true,
};
const butembo: ZoneTarif = { id: 4, ville: 'Butembo', est_entrepot: false, prix_kg: 90, forfait_entrepot: null, forfait_proximite: 3000, forfait_domicile: null };
const express = { id: 2, type: 'Livraison Express', frais_livraison: 15000, lieux: ['Goma', 'Bukavu'] };
const magasin = { id: 5, type: 'Retrait Magasin', frais_livraison: 0, lieux: '["Goma - Entrepôt Central", "Bukavu - Dépôt"]' };

describe('calculerTransport', () => {
  it('additionne acheminement au kg, forfait de remise et supplément de service', () => {
    const r = calculerTransport({ zone: goma, modalite: 'domicile', service: express, poids_kg: 120 });
    expect(r.disponible).toBe(true);
    expect(r.lignes.map((l) => [l.code, l.montant_cdf])).toEqual([['acheminement', 6000], ['remise', 5000], ['service', 15000]]);
    expect(r.total_cdf).toBe(26000);
    expect(r.delai).toEqual({ min: 1, max: 2 });
  });

  it('le prix varie avec le poids et la zone', () => {
    const leger = calculerTransport({ zone: goma, modalite: 'proximite', poids_kg: 10 }).total_cdf;
    const lourd = calculerTransport({ zone: goma, modalite: 'proximite', poids_kg: 100 }).total_cdf;
    const loin = calculerTransport({ zone: butembo, modalite: 'proximite', poids_kg: 10 }).total_cdf;
    expect(leger).toBe(2500);
    expect(lourd).toBe(7000);
    expect(loin).toBe(3900);
  });

  it('refuse une modalité non proposée dans la zone', () => {
    const r = calculerTransport({ zone: butembo, modalite: 'domicile', poids_kg: 5 });
    expect(r.disponible).toBe(false);
    expect(r.motif).toMatch(/Butembo/);
    expect(calculerTransport({ zone: butembo, modalite: 'entrepot', poids_kg: 5 }).disponible).toBe(false);
  });

  it('refuse un service qui ne dessert pas la zone, ou une zone absente/inactive', () => {
    expect(calculerTransport({ zone: butembo, modalite: 'proximite', service: express, poids_kg: 5 }).disponible).toBe(false);
    expect(calculerTransport({ zone: null, modalite: 'entrepot', poids_kg: 5 }).disponible).toBe(false);
    expect(calculerTransport({ zone: { ...goma, actif: false }, modalite: 'entrepot', poids_kg: 5 }).disponible).toBe(false);
  });
});

describe('modalitesDisponibles / serviceDessertZone / poidsLigneKg', () => {
  it('liste les modalités configurées (entrepôt seulement si la zone en a un)', () => {
    expect(modalitesDisponibles(goma)).toEqual(['entrepot', 'proximite', 'domicile']);
    expect(modalitesDisponibles(butembo)).toEqual(['proximite']);
    expect(modalitesDisponibles({ ...goma, est_entrepot: false })).toEqual(['proximite', 'domicile']);
  });

  it('reconnaît la ville dans les lieux du service, accents et suffixe compris', () => {
    expect(serviceDessertZone(magasin, { ville: 'goma' })).toBe(true);
    expect(serviceDessertZone(magasin, { ville: 'Beni' })).toBe(false);
    expect(serviceDessertZone({ id: 9, type: 'Partout', lieux: [] }, { ville: 'Kindu' })).toBe(true);
  });

  it('convertit la quantité en kg', () => {
    expect(poidsLigneKg({ qte: 3, equivalence_kg: 50 })).toBe(150);
    expect(poidsLigneKg({ qte: 3, equivalence_kg: null })).toBe(3);
  });
});

describe('helper.production', () => {
  it('déduit la saison agricole du mois de production', () => {
    expect(saisonAgricole('2024-10-05')?.code).toBe('A');
    expect(saisonAgricole('2025-01-20')?.libelle).toMatch(/Saison A 2024-2025/);
    expect(saisonAgricole('2024-02-15')?.code).toBe('B');
    expect(saisonAgricole('2024-07-15')?.code).toBe('C');
    expect(saisonAgricole('pas une date')).toBeNull();
  });

  it('synthétise les lots disponibles (producteurs, période, saisons, expiration)', () => {
    const s = syntheseProduction([
      { date_production: '2024-02-15', qte: 30, qte_restante: 10, id_membre: 1, date_expiration: '2024-08-01' },
      { date_production: '2024-03-01', qte: 20, qte_restante: 20, id_membre: 2, campagne: 'Saison B', annee: 2024 },
      { date_production: '2023-10-01', qte: 50, qte_restante: 0, id_membre: 3 },
    ]);
    expect(s).toEqual({
      nombre_lots: 2, nombre_producteurs: 2, premiere_production: '2024-02-15', derniere_production: '2024-03-01',
      saisons: ['Saison B 2024 (févr. → juin)', 'Saison B 2024'], expiration_proche: '2024-08-01',
    });
  });

  it('traduit le statut de commande', () => {
    expect(statutCommande(0).code).toBe('en_attente_paiement');
    expect(statutCommande(3).code).toBe('payee');
    expect(statutCommande(4).libelle).toBe('Livrée');
  });
});

describe('transport payé par emballage', () => {
    const { calculerTransport, tarifsEmballage } = require('../helper.transport')
    const goma = { id: 1, ville: 'Goma', est_entrepot: true, prix_kg: 50, forfait_entrepot: 0, forfait_domicile: 5000, delai_min_jours: 1, delai_max_jours: 2, tarifs_emballage: { '1': 3000, '2': 2000 } }

    it('facture chaque type de sac à son tarif de zone, le reste au poids', () => {
        const r = calculerTransport({
            zone: goma, modalite: 'entrepot', poids_kg: 0,
            colis: [
                { id_emballage: 1, emballage: 'Sac bande rouge', qte: 2, poids_kg: 340 },
                { id_emballage: 1, emballage: 'Sac bande rouge', qte: 1, poids_kg: 170 },
                { id_emballage: 2, emballage: 'Sac bande bleue', qte: 1, poids_kg: 120 },
                { id_emballage: 3, emballage: 'Sac bande jaune', qte: 1, poids_kg: 80 }, // pas de tarif -> au poids
                { id_emballage: null, qte: 20, poids_kg: 20 },
            ],
        })
        const ach = r.lignes.filter((l: any) => l.code === 'acheminement')
        expect(ach.map((l: any) => [l.calcul, l.montant_cdf])).toEqual([
            ['3 sacs bande rouge × 3 000 CDF · 510 kg, ≈ 17,65 CDF/kg', 9000],
            ['1 sac bande bleue × 2 000 CDF · 120 kg, ≈ 16,67 CDF/kg', 2000],
            ['100 kg × 50 CDF/kg', 5000],
        ])
        expect(r.total_cdf).toBe(16000)
    })

    it('sans colis : acheminement au poids comme avant', () => {
        const r = calculerTransport({ zone: goma, modalite: 'domicile', poids_kg: 20 })
        expect(r.lignes[0]).toMatchObject({ calcul: '20 kg × 50 CDF/kg', montant_cdf: 1000 })
        expect(r.total_cdf).toBe(6000)
    })

    it('lit les tarifs sérialisés et ignore les valeurs nulles', () => {
        expect(Array.from(tarifsEmballage({ tarifs_emballage: '{"1":3000,"2":0,"x":5}' }).entries())).toEqual([[1, 3000]])
    })
})

describe('même sac, contenance selon le produit', () => {
    const { calculerTransport } = require('../helper.transport')
    it('un sac bande rouge coûte le même prix, le coût au kg dépend du produit', () => {
        const zone = { id: 1, ville: 'Goma', est_entrepot: true, prix_kg: 50, forfait_entrepot: 0, tarifs_emballage: { '1': 3000 } }
        const pdt = calculerTransport({ zone, modalite: 'entrepot', poids_kg: 0, colis: [{ id_emballage: 1, emballage: 'Sac bande rouge', qte: 1, poids_kg: 170 }] })
        const haricot = calculerTransport({ zone, modalite: 'entrepot', poids_kg: 0, colis: [{ id_emballage: 1, emballage: 'Sac bande rouge', qte: 1, poids_kg: 200 }] })
        expect(pdt.total_cdf).toBe(3000)
        expect(haricot.total_cdf).toBe(3000)
        expect(pdt.lignes[0].calcul).toContain('≈ 17,65 CDF/kg')
        expect(haricot.lignes[0].calcul).toContain('≈ 15 CDF/kg')
    })
})
