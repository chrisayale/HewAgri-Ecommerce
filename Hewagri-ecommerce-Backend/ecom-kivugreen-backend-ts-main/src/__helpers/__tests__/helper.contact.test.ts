import { courrielNotification, normaliserAbonnement, normaliserMessage } from '../helper.contact';

describe('helper.contact', () => {
    const base = { nom: '  Amani   Kahindo ', email: 'Amani@Exemple.CD ', telephone: '+243 82 539 1607', sujet: 'commande', message: 'Bonjour, où en est ma commande ?' };

    describe('normaliserMessage', () => {
        it('accepte et nettoie un message valide', () => {
            const r = normaliserMessage(base);
            expect(r.erreur).toBeUndefined();
            expect(r.message).toEqual({ nom: 'Amani Kahindo', email: 'amani@exemple.cd', telephone: '+243825391607', sujet: 'commande', message: 'Bonjour, où en est ma commande ?' });
            expect(r.robot).toBe(false);
        });
        it('rend le téléphone facultatif et le sujet « autre » par défaut', () => {
            const r = normaliserMessage({ ...base, telephone: '', sujet: '' });
            expect(r.message?.telephone).toBeNull();
            expect(r.message?.sujet).toBe('autre');
        });
        it('refuse un nom trop court', () => expect(normaliserMessage({ ...base, nom: 'A' }).erreur).toMatch(/nom/));
        it('refuse un email invalide', () => expect(normaliserMessage({ ...base, email: 'amani@exemple' }).erreur).toMatch(/email/));
        it('refuse un téléphone mal formé', () => expect(normaliserMessage({ ...base, telephone: '12345' }).erreur).toMatch(/téléphone/));
        it('refuse un sujet inconnu', () => expect(normaliserMessage({ ...base, sujet: 'pub' }).erreur).toMatch(/sujet/));
        it('refuse un message trop court', () => expect(normaliserMessage({ ...base, message: 'Salut' }).erreur).toMatch(/court/));
        it('repère le champ piège rempli par un robot', () => expect(normaliserMessage({ ...base, site_web: 'http://spam' }).robot).toBe(true));
    });

    describe('courrielNotification', () => {
        it('échappe le HTML saisi par le visiteur', () => {
            const m = normaliserMessage({ ...base, message: '<script>alert(1)</script> bonjour' }).message!;
            const c = courrielNotification(m, 12);
            expect(c.html).not.toContain('<script>');
            expect(c.html).toContain('&lt;script&gt;');
            expect(c.subject).toBe('[HewAgri] Commande ou livraison — Amani Kahindo');
            expect(c.text).toContain('Message n° 12');
        });
    });

    describe('normaliserAbonnement', () => {
        it('nettoie l\'adresse', () => expect(normaliserAbonnement({ email: '  Amani@Exemple.CD ' })).toEqual({ email: 'amani@exemple.cd', robot: false }));
        it('refuse une adresse invalide', () => expect(normaliserAbonnement({ email: 'amani@exemple' }).erreur).toMatch(/valide/));
        it('refuse une adresse vide', () => expect(normaliserAbonnement({}).erreur).toMatch(/valide/));
        it('repère le robot', () => expect(normaliserAbonnement({ email: 'a@b.cd', site_web: 'x' }).robot).toBe(true));
    });
});
