import {
    calculerExpirationCarte,
    determinerStatutCarte,
    peutCommanderCarte,
    calculerPrixCarteDevise,
    resoudreNumeroPaiement,
} from '../helper.cartemembre';

describe('helper.cartemembre', () => {
    describe('calculerExpirationCarte', () => {
        it("expiration = date d'achat + 1 an exactement", () => {
            const date_achat = new Date('2025-06-15T10:00:00Z');
            const expiration = calculerExpirationCarte({ date_achat });
            expect(expiration.getUTCFullYear()).toBe(2026);
            expect(expiration.getUTCMonth()).toBe(date_achat.getUTCMonth());
            expect(expiration.getUTCDate()).toBe(date_achat.getUTCDate());
        });
    });

    describe('determinerStatutCarte', () => {
        it("non_achetee si aucune date d'achat", () => {
            expect(determinerStatutCarte({ date_achat_carte: null, date_expiration_carte: null })).toBe('non_achetee');
        });

        it("active si la date d'expiration est dans le futur", () => {
            const maintenant = new Date('2026-01-01');
            const statut = determinerStatutCarte({
                date_achat_carte: '2025-06-01',
                date_expiration_carte: '2026-06-01',
                maintenant,
            });
            expect(statut).toBe('active');
        });

        it('expiree si la date d\'expiration est passée', () => {
            const maintenant = new Date('2026-07-01');
            const statut = determinerStatutCarte({
                date_achat_carte: '2025-06-01',
                date_expiration_carte: '2026-06-01',
                maintenant,
            });
            expect(statut).toBe('expiree');
        });
    });

    describe('peutCommanderCarte', () => {
        it('bloque la commande si une carte est déjà active', () => {
            expect(peutCommanderCarte({ statut_carte: 'active' })).toBe(false);
        });
        it('autorise si non_achetee ou expiree', () => {
            expect(peutCommanderCarte({ statut_carte: 'non_achetee' })).toBe(true);
            expect(peutCommanderCarte({ statut_carte: 'expiree' })).toBe(true);
        });
    });

    describe('calculerPrixCarteDevise', () => {
        it('CDF : passthrough, pas de conversion', () => {
            const prix = calculerPrixCarteDevise({ prix_carte_cdf: 5000, devise: 'CDF', taux_change: 2800 });
            expect(prix).toEqual({ montant: 5000, devise: 'CDF' });
        });

        it('USD : divise par le taux de change (même convention que Services.converterDevise)', () => {
            const prix = calculerPrixCarteDevise({ prix_carte_cdf: 5600, devise: 'USD', taux_change: 2800 });
            expect(prix.devise).toBe('USD');
            expect(prix.montant).toBe(2);
        });
    });

    describe('resoudreNumeroPaiement', () => {
        it('"Mon numéro" utilise le téléphone du membre', () => {
            const decision = resoudreNumeroPaiement({ mode: 'moi', numero_membre: '+243800000001' });
            expect(decision.autorise).toBe(true);
            expect(decision.numero).toBe('+243800000001');
        });

        it('rejette "Mon numéro" si le membre n\'a aucun téléphone enregistré', () => {
            const decision = resoudreNumeroPaiement({ mode: 'moi', numero_membre: undefined });
            expect(decision.autorise).toBe(false);
        });

        it('"Autre numéro" utilise le numéro précisé', () => {
            const decision = resoudreNumeroPaiement({ mode: 'autre', numero_membre: '+243800000001', numero_autre: '+243900000002' });
            expect(decision.autorise).toBe(true);
            expect(decision.numero).toBe('+243900000002');
        });

        it('rejette "Autre numéro" si rien n\'est précisé', () => {
            const decision = resoudreNumeroPaiement({ mode: 'autre', numero_membre: '+243800000001' });
            expect(decision.autorise).toBe(false);
        });
    });
});
