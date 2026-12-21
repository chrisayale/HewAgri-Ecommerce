import {
    accepteOffres, messageNouvelleDemande, messageNouvelleOffre, messageOffreRetenue, normaliserDemande, normaliserOffre,
    quantiteTexte, referenceDemande, resumeDemande, statutEffectif,
} from '../helper.demandesachat';

const NOW = new Date('2026-12-21T10:00:00Z');
const base = {
    produit: 'Haricot rouge', quantite: '2,5', unite: 'tonne', prix_unitaire: '1 200 000', devise: 'cdf',
    conditions_livraison: 'entrepot_kivugreen', lieu_livraison: 'Goma', conditions_paiement: 'livraison',
    modes_paiement: ['mobile_money', 'inconnu', 'mobile_money'], date_limite: '2026-12-31',
};

describe('normaliserDemande', () => {
    it('accepte une demande « autre produit » et normalise les nombres, la devise et les modes', () => {
        const { demande, erreur } = normaliserDemande(base, { now: NOW });
        expect(erreur).toBeUndefined();
        expect(demande).toMatchObject({ id_produit: null, produit: 'Haricot rouge', quantite: 2.5, prix_unitaire: 1200000, devise: 'CDF', modes_paiement: ['mobile_money'] });
        // Fin de journée à Goma (UTC+2).
        expect(demande!.date_limite.toISOString()).toBe('2026-12-31T21:59:59.000Z');
    });

    it('prend le nom du produit du catalogue et refuse un produit inconnu', () => {
        expect(normaliserDemande({ ...base, id_produit: 7, produit: 'ignoré' }, { produitCatalogue: { id: 7, produit: 'Maïs grain' }, now: NOW }).demande?.produit).toBe('Maïs grain');
        expect(normaliserDemande({ ...base, id_produit: 7 }, { produitCatalogue: null, now: NOW }).erreur).toMatch(/plus au catalogue/);
    });

    it.each([
        [{ quantite: 0 }, /quantité/],
        [{ unite: 'boite' }, /unité/],
        [{ prix_unitaire: '' }, /prix unitaire/],
        [{ devise: 'EUR' }, /Devise/],
        [{ conditions_livraison: 'x' }, /conditions de livraison/],
        [{ conditions_livraison: 'livre_adresse' }, /adresse de livraison/],
        [{ conditions_paiement: 'acompte' }, /acompte/],
        [{ conditions_paiement: 'terme', delai_paiement_jours: 0 }, /délai de paiement/],
        [{ modes_paiement: [] }, /mode de paiement/],
        [{ date_limite: '2026-12-20' }, /déjà passée/],
        [{ date_limite: '2027-06-01' }, /90 jours/],
        [{ date_livraison: '2026-12-25' }, /après la date limite/],
    ])('refuse %j', (modif, motif) => {
        expect(normaliserDemande({ ...base, ...modif }, { now: NOW }).erreur).toMatch(motif as RegExp);
    });

    it("garde l'acompte et le délai seulement pour la condition concernée", () => {
        expect(normaliserDemande({ ...base, conditions_paiement: 'acompte', acompte_pct: '30', delai_paiement_jours: 20 }, { now: NOW }).demande).toMatchObject({ acompte_pct: 30, delai_paiement_jours: null });
        expect(normaliserDemande({ ...base, conditions_paiement: 'terme', delai_paiement_jours: 30 }, { now: NOW }).demande).toMatchObject({ acompte_pct: null, delai_paiement_jours: 30 });
    });
});

describe('statut et offres', () => {
    it('une demande ouverte dont la date limite est passée est expirée', () => {
        expect(statutEffectif({ statut: 'ouverte', date_limite: '2026-12-20T00:00:00Z' }, NOW)).toBe('expiree');
        expect(statutEffectif({ statut: 'attribuee', date_limite: '2026-12-20T00:00:00Z' }, NOW)).toBe('attribuee');
        expect(accepteOffres({ statut: 'ouverte', date_limite: '2026-12-22T00:00:00Z' }, NOW)).toBe(true);
    });

    it("valide l'offre d'une coopérative", () => {
        expect(normaliserOffre({ quantite: '2', prix_unitaire: '1100000', delai_livraison_jours: '5' }, { quantite: '2.50' }).offre).toEqual({ quantite: 2, prix_unitaire: 1100000, delai_livraison_jours: 5, message: null });
        expect(normaliserOffre({ quantite: 3, prix_unitaire: 1, delai_livraison_jours: 5 }, { quantite: 2.5 }).erreur).toMatch(/plus que la quantité/);
        expect(normaliserOffre({ quantite: 1, prix_unitaire: 1, delai_livraison_jours: 0 }, { quantite: 2.5 }).erreur).toMatch(/délai/);
    });
});

describe('textes', () => {
    const d = { reference: 'DA-2612-00042', quantite: 2.5, unite: 'tonne', produit: 'Haricot rouge', prix_unitaire: 1200000, devise: 'CDF', lieu_livraison: 'Goma', date_limite: '2026-12-31T21:59:59Z', conditions_paiement: 'livraison' };
    it('formate quantité, résumé et référence', () => {
        expect(quantiteTexte(1, 'sac')).toBe('1 sac');
        expect(quantiteTexte(2.5, 'tonne')).toBe('2,5 tonnes');
        expect(resumeDemande(d)).toBe('2,5 tonnes de Haricot rouge à 1 200 000 CDF/tonne');
        expect(referenceDemande(42, NOW)).toBe('DA-2612-00042');
    });
    it('rédige les notifications', () => {
        expect(messageNouvelleDemande(d)).toContain("Offres jusqu'au 31/12/2026");
        expect(messageNouvelleDemande(d)).toContain('POS > Demandes d\'achat');
        expect(messageNouvelleOffre({ reference: d.reference, cooperative: 'COOPABU', quantite: 2, unite: 'tonne', prix_unitaire: 1100000, devise: 'CDF', delai_livraison_jours: 1 })).toContain('livraison sous 1 jour.');
        expect(messageOffreRetenue({ reference: d.reference, client: 'Awa K.', telephone: '+243800000000', produit: 'Haricot rouge' })).toContain('joignable au +243800000000');
    });
});
