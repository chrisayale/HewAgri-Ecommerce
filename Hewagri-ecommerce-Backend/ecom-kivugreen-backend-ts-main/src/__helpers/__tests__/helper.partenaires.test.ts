import { libelleDelai, lireTrajets, normaliserDemandeTransporteur } from '../helper.partenaires';

describe('helper.partenaires - demande transporteur', () => {
    const base = {
        nom: '  Transco   SARL ',
        contact_nom: 'Jean Mumbere',
        phone: '+243 82 539 1607',
        email: 'Contact@Transco.CD ',
        trajets: [
            { depart: 'Goma', arrivee: 'Bukavu', prix: '0,25', unite: 'kg', devise: 'usd', delai: '2', delai_unite: 'jour' },
            { depart: 'Goma', arrivee: 'Butembo', prix: 15, unite: 'sac', devise: 'USD', delai: 1, delai_unite: 'semaine' },
        ],
    };

    it('accepte et nettoie une demande valide', () => {
        const r = normaliserDemandeTransporteur(base);
        expect(r.erreur).toBeUndefined();
        expect(r.robot).toBe(false);
        expect(r.demande).toEqual({
            nom: 'Transco SARL',
            contact_nom: 'Jean Mumbere',
            phone: '+243825391607',
            email: 'contact@transco.cd',
            description: null,
            trajets: [
                { depart: 'Goma', arrivee: 'Bukavu', prix: 0.25, unite: 'kg', devise: 'USD', delai: 2, delai_unite: 'jour' },
                { depart: 'Goma', arrivee: 'Butembo', prix: 15, unite: 'sac', devise: 'USD', delai: 1, delai_unite: 'semaine' },
            ],
        });
    });

    it('exige au moins un trajet', () => expect(normaliserDemandeTransporteur({ ...base, trajets: [] }).erreur).toMatch(/au moins un trajet/));
    it('exige un téléphone valide', () => expect(normaliserDemandeTransporteur({ ...base, phone: '123' }).erreur).toMatch(/téléphone/));
    it('refuse un email invalide', () => expect(normaliserDemandeTransporteur({ ...base, email: 'x@y' }).erreur).toMatch(/email/));
    it('refuse un prix nul ou absent', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [{ depart: 'Goma', arrivee: 'Bukavu', prix: 0, unite: 'kg', delai: 1, delai_unite: 'jour' }] }).erreur).toMatch(/Trajet 1 : .*prix/));
    it('refuse une unité autre que kg ou sac', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [{ depart: 'Goma', arrivee: 'Bukavu', prix: 5, unite: 'tonne', delai: 1, delai_unite: 'jour' }] }).erreur).toMatch(/kg ou par sac/));
    it('refuse un départ identique à l\'arrivée', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [{ depart: 'Goma', arrivee: 'goma', prix: 5, unite: 'kg', delai: 1, delai_unite: 'jour' }] }).erreur).toMatch(/différents/));
    it('refuse un trajet en double', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [base.trajets[1], { ...base.trajets[1], prix: 20 }] }).erreur).toMatch(/Trajet 2 : .*déjà/));
    it('exige un délai de livraison entier', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [{ ...base.trajets[0], delai: '1.5' }] }).erreur).toMatch(/délai/));
    it('refuse une unité de délai inconnue', () =>
        expect(normaliserDemandeTransporteur({ ...base, trajets: [{ ...base.trajets[0], delai_unite: 'année' }] }).erreur).toMatch(/heures, jours, semaines ou mois/));
    it('écrit le délai au singulier ou au pluriel', () => {
        expect(libelleDelai({ delai: 1, delai_unite: 'semaine' })).toBe('1 semaine');
        expect(libelleDelai({ delai: 3, delai_unite: 'jour' })).toBe('3 jours');
        expect(libelleDelai({ delai: 2, delai_unite: 'mois' })).toBe('2 mois');
        expect(libelleDelai({})).toBe('');
    });
    it('repère le champ piège rempli par un robot', () => expect(normaliserDemandeTransporteur({ ...base, site_web: 'x' }).robot).toBe(true));

    it('relit la colonne trajets sans lever d\'erreur', () => {
        expect(lireTrajets('[{"depart":"Goma"}]')).toEqual([{ depart: 'Goma' }]);
        expect(lireTrajets('pas du json')).toEqual([]);
        expect(lireTrajets(null)).toEqual([]);
    });
});
