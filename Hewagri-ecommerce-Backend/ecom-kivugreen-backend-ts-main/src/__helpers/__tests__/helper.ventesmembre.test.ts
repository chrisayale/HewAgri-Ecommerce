import { attribuerVentesMembre } from '../helper.ventesmembre';

const commande = (o: Record<string, any>) => ({
    id: 1, transaction: 'VNT-1', state: 4, qte: 10, prix_unit: 1000, prix_total: 10000, currency: 'CDF',
    montant_commission_cooperative: 500, montant_commission_kivugreen: 300, montant_net_producteur: 9200,
    createdAt: '2026-12-01T10:00:00Z', id_produit: 5, __tbl_ecom_produit: { produit: 'Sorgho' }, ...o,
});

describe('helper.ventesmembre attribuerVentesMembre', () => {
    it('répartit montants et commissions au prorata de la quantité servie par le membre', () => {
        const { ventes, synthese } = attribuerVentesMembre([{ id_commande: 1, qte: 4, commande: commande({}) }]);
        expect(ventes[0]).toEqual(expect.objectContaining({ qte_membre: 4, part: 0.4, montant_brut: 4000, commission_cooperative: 200, commission_kivugreen: 120, net_producteur: 3680, realisee: true }));
        expect(synthese).toEqual(expect.objectContaining({ nb_ventes: 1, qte_vendue: 4, chiffre_affaires: 4000, commissions: 320, net_producteur: 3680 }));
    });

    it('cumule plusieurs lots du même membre sur une même ligne de commande', () => {
        const { ventes } = attribuerVentesMembre([
            { id_commande: 1, qte: 3, commande: commande({}) },
            { id_commande: 1, qte: 2, commande: commande({}) },
        ]);
        expect(ventes).toHaveLength(1);
        expect(ventes[0].qte_membre).toBe(5);
        expect(ventes[0].montant_brut).toBe(5000);
    });

    it("exclut du chiffre d'affaires les commandes non payées et annulées, mais les compte", () => {
        const { synthese } = attribuerVentesMembre([
            { id_commande: 1, qte: 10, commande: commande({ id: 1 }) },
            { id_commande: 2, qte: 10, commande: commande({ id: 2, state: 0 }) },
            { id_commande: 3, qte: 10, commande: commande({ id: 3, state: 1 }) },
        ]);
        expect(synthese.nb_ventes).toBe(1);
        expect(synthese.chiffre_affaires).toBe(10000);
        expect(synthese.nb_en_attente_paiement).toBe(1);
        expect(synthese.nb_annulees).toBe(1);
    });

    it('laisse le net producteur à null quand la commande ne le porte pas (jamais estimé)', () => {
        const { ventes, synthese } = attribuerVentesMembre([{ id_commande: 1, qte: 10, commande: commande({ montant_net_producteur: null }) }]);
        expect(ventes[0].net_producteur).toBeNull();
        expect(synthese.net_producteur).toBe(0);
    });

    it('agrège par produit et trie par montant décroissant', () => {
        const { synthese } = attribuerVentesMembre([
            { id_commande: 1, qte: 2, commande: commande({ id: 1 }) },
            { id_commande: 2, qte: 1, commande: commande({ id: 2, id_produit: 6, prix_total: 50000, __tbl_ecom_produit: { produit: 'Café' } }) },
        ]);
        expect(synthese.par_produit.map(p => p.produit)).toEqual(['Café', 'Sorgho']);
    });
});
