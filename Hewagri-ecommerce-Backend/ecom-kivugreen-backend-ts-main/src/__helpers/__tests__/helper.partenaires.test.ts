import { libelleDelai, lireTrajets, normaliserDemandeTransporteur } from '../helper.partenaires';

describe('helper.partenaires - demande transporteur', () => {
    // Trajets définis par l'administrateur : le transporteur choisit et fixe son prix.
    const reseau = [
        { id: 1, depart: 'Centre de Mutwanga (Beni)', arrivee: 'Goma', delai: 2, delai_unite: 'jour' as const, actif: true },
        { id: 2, depart: 'Centre de Kabare (Bukavu)', arrivee: 'Goma', delai: 1, delai_unite: 'semaine' as const, actif: true },
        { id: 3, depart: 'Ancien centre', arrivee: 'Goma', delai: 3, delai_unite: 'jour' as const, actif: false },
    ];
    const base = {
        nom: '  Transco   SARL ',
        contact_nom: 'Jean Mumbere',
        phone: '+243 82 539 1607',
        email: 'Contact@Transco.CD ',
        trajets: [
            // Départ, arrivée et délai envoyés par le client sont ignorés : ceux de l'admin font foi.
            { id_trajet: 1, depart: 'Ailleurs', prix: '0,25', unite: 'kg', devise: 'usd', delai: 9 },
            { id_trajet: '2', prix: 15, unite: 'sac', devise: 'USD' },
        ],
    };
    const n = (body: any) => normaliserDemandeTransporteur(body, reseau);

    it('accepte une demande valide et recopie départ, arrivée et délai du trajet de l\'admin', () => {
        const r = n(base);
        expect(r.erreur).toBeUndefined();
        expect(r.robot).toBe(false);
        expect(r.demande).toEqual({
            nom: 'Transco SARL',
            contact_nom: 'Jean Mumbere',
            phone: '+243825391607',
            email: 'contact@transco.cd',
            description: null,
            trajets: [
                { id_trajet: 1, depart: 'Centre de Mutwanga (Beni)', arrivee: 'Goma', prix: 0.25, unite: 'kg', devise: 'USD', delai: 2, delai_unite: 'jour' },
                { id_trajet: 2, depart: 'Centre de Kabare (Bukavu)', arrivee: 'Goma', prix: 15, unite: 'sac', devise: 'USD', delai: 1, delai_unite: 'semaine' },
            ],
        });
    });

    it('exige au moins un trajet', () => expect(n({ ...base, trajets: [] }).erreur).toMatch(/au moins un trajet/));
    it('exige un téléphone valide', () => expect(n({ ...base, phone: '123' }).erreur).toMatch(/téléphone/));
    it('refuse un email invalide', () => expect(n({ ...base, email: 'x@y' }).erreur).toMatch(/email/));
    it('refuse un trajet inventé, inconnu ou désactivé par l\'admin', () => {
        expect(n({ ...base, trajets: [{ depart: 'Goma', arrivee: 'Bukavu', prix: 5, unite: 'kg' }] }).erreur).toMatch(/Trajet 1 : choisissez un trajet dans la liste/);
        expect(n({ ...base, trajets: [{ id_trajet: 99, prix: 5, unite: 'kg' }] }).erreur).toMatch(/choisissez un trajet/);
        expect(n({ ...base, trajets: [{ id_trajet: 3, prix: 5, unite: 'kg' }] }).erreur).toMatch(/choisissez un trajet/);
        expect(normaliserDemandeTransporteur(base).erreur).toMatch(/choisissez un trajet/);
    });
    it('refuse un prix nul ou absent', () =>
        expect(n({ ...base, trajets: [{ id_trajet: 1, prix: 0, unite: 'kg' }] }).erreur).toMatch(/Trajet 1 : .*prix/));
    it('refuse une unité autre que kg ou sac', () =>
        expect(n({ ...base, trajets: [{ id_trajet: 1, prix: 5, unite: 'tonne' }] }).erreur).toMatch(/kg ou par sac/));
    it('accepte le même trajet au kg et au sac, mais pas deux fois la même unité', () => {
        expect(n({ ...base, trajets: [{ id_trajet: 1, prix: 5, unite: 'kg' }, { id_trajet: 1, prix: 40, unite: 'sac' }] }).erreur).toBeUndefined();
        expect(n({ ...base, trajets: [{ id_trajet: 1, prix: 5, unite: 'kg' }, { id_trajet: 1, prix: 6, unite: 'kg' }] }).erreur).toMatch(/Trajet 2 : .*déjà/);
    });
    it('écrit le délai au singulier ou au pluriel', () => {
        expect(libelleDelai({ delai: 1, delai_unite: 'semaine' })).toBe('1 semaine');
        expect(libelleDelai({ delai: 3, delai_unite: 'jour' })).toBe('3 jours');
        expect(libelleDelai({ delai: 2, delai_unite: 'mois' })).toBe('2 mois');
        expect(libelleDelai({})).toBe('');
    });
    it('repère le champ piège rempli par un robot', () => expect(n({ ...base, site_web: 'x' }).robot).toBe(true));

    it('relit la colonne trajets sans lever d\'erreur', () => {
        expect(lireTrajets('[{"depart":"Goma"}]')).toEqual([{ depart: 'Goma' }]);
        expect(lireTrajets('pas du json')).toEqual([]);
        expect(lireTrajets(null)).toEqual([]);
    });
});
