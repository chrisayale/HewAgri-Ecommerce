import { validerDeclarationTelephone, construireEmailKivugreenCandidat, construireMessageCreationCompte, LIENS_PROCHE } from '../helper.enrolementmembre';

describe('helper.enrolementmembre', () => {
    describe('validerDeclarationTelephone', () => {
        it('a_telephone=true : exige le téléphone personnel', () => {
            expect(validerDeclarationTelephone({ a_telephone: true, phone: undefined }).autorise).toBe(false);
            expect(validerDeclarationTelephone({ a_telephone: true, phone: '+243800000000' }).autorise).toBe(true);
        });

        it('a_telephone=false : exige lien_proche valide, nom_proche, telephone_proche', () => {
            const sansRien = validerDeclarationTelephone({ a_telephone: false });
            expect(sansRien.autorise).toBe(false);

            const lienInvalide = validerDeclarationTelephone({ a_telephone: false, lien_proche: 'Collègue', nom_proche: 'X', telephone_proche: '+243800000001' });
            expect(lienInvalide.autorise).toBe(false);

            const ok = validerDeclarationTelephone({ a_telephone: false, lien_proche: 'Père', nom_proche: 'Jean Mukeba', telephone_proche: '+243800000001' });
            expect(ok.autorise).toBe(true);
        });

        it("lien_proche='Autre' exige lien_proche_autre", () => {
            const sansAutre = validerDeclarationTelephone({ a_telephone: false, lien_proche: 'Autre', nom_proche: 'X', telephone_proche: '+243800000001' });
            expect(sansAutre.autorise).toBe(false);

            const avecAutre = validerDeclarationTelephone({ a_telephone: false, lien_proche: 'Autre', lien_proche_autre: 'Voisin', nom_proche: 'X', telephone_proche: '+243800000001' });
            expect(avecAutre.autorise).toBe(true);
        });

        it('accepte tous les libellés officiels de LIENS_PROCHE', () => {
            for (const lien of LIENS_PROCHE) {
                const d = validerDeclarationTelephone({ a_telephone: false, lien_proche: lien, lien_proche_autre: lien === 'Autre' ? 'x' : undefined, nom_proche: 'X', telephone_proche: '+243800000001' });
                expect(d.autorise).toBe(true);
            }
        });
    });

    describe('construireEmailKivugreenCandidat', () => {
        it('construit prenom.nom@kivugreen.cd sans accents/espaces', () => {
            expect(construireEmailKivugreenCandidat({ prenom: 'Jean', nom: 'Mukeba' })).toBe('jean.mukeba@kivugreen.cd');
            expect(construireEmailKivugreenCandidat({ prenom: 'José', nom: "O'Brien" })).toBe('jose.obrien@kivugreen.cd');
        });

        it('ajoute un suffixe numérique différent à chaque nouvelle tentative (évite les collisions)', () => {
            const c1 = construireEmailKivugreenCandidat({ prenom: 'Jean', nom: 'Mukeba', tentative: 1 });
            expect(c1).toMatch(/^jean\.mukeba\d{4}@kivugreen\.cd$/);
        });

        it("retombe sur 'membre' si prenom/nom absents", () => {
            expect(construireEmailKivugreenCandidat({})).toBe('membre@kivugreen.cd');
        });
    });

    describe('construireMessageCreationCompte', () => {
        it('inclut le nom, l\'identifiant et le PIN', () => {
            const msg = construireMessageCreationCompte({ nom: 'Mukeba', identifiant: 'jean.mukeba@kivugreen.cd', pin: '1234' });
            expect(msg).toContain('Mukeba');
            expect(msg).toContain('jean.mukeba@kivugreen.cd');
            expect(msg).toContain('1234');
        });
    });
});
