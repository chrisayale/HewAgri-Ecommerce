import { normaliserArticle, slugifier, slugLibre, tempsLecture } from '../helper.blog';

describe('helper.blog', () => {
    describe('slugifier', () => {
        it('retire accents, ponctuation et majuscules', () => {
            expect(slugifier('Récolte & stockage : 5 conseils !')).toBe('recolte-stockage-5-conseils');
        });
        it('donne une adresse même pour un titre sans lettre', () => {
            expect(slugifier('!!!')).toBe('article');
        });
        it('limite la longueur sans tiret final', () => {
            const s = slugifier('mot '.repeat(60));
            expect(s.length).toBeLessThanOrEqual(80);
            expect(s.endsWith('-')).toBe(false);
        });
    });

    describe('slugLibre', () => {
        it('garde le slug libre', () => expect(slugLibre('mais', ['haricot'])).toBe('mais'));
        it('numérote le premier suffixe libre', () => expect(slugLibre('mais', ['mais', 'mais-2'])).toBe('mais-3'));
    });

    describe('tempsLecture', () => {
        it('compte au moins une minute', () => expect(tempsLecture('court')).toBe(1));
        it('compte 200 mots par minute', () => expect(tempsLecture('mot '.repeat(600))).toBe(3));
    });

    describe('normaliserArticle', () => {
        const base = { titre: 'Semer le haricot', categorie: 'conseils', contenu: '## Quand semer\n\nEn **septembre**, après les premières pluies.' };

        it('accepte un article valide, brouillon par défaut', () => {
            const r = normaliserArticle(base);
            expect(r.erreur).toBeUndefined();
            expect(r.article?.statut).toBe('brouillon');
            expect(r.article?.auteur).toBeNull();
        });
        it('tire un résumé du texte sans la mise en forme', () => {
            expect(normaliserArticle(base).article?.resume).toBe('Quand semer En septembre, après les premières pluies.');
        });
        it('garde le résumé saisi', () => {
            expect(normaliserArticle({ ...base, resume: 'Mon résumé' }).article?.resume).toBe('Mon résumé');
        });
        it('refuse un titre vide', () => expect(normaliserArticle({ ...base, titre: '  ' }).erreur).toMatch(/titre/));
        it('refuse une catégorie inconnue', () => expect(normaliserArticle({ ...base, categorie: 'sport' }).erreur).toMatch(/Catégorie/));
        it('refuse un contenu vide', () => expect(normaliserArticle({ ...base, contenu: '' }).erreur).toMatch(/contenu/));
        it('refuse un statut inconnu', () => expect(normaliserArticle({ ...base, statut: 'archive' }).erreur).toMatch(/Statut/));
    });
});
