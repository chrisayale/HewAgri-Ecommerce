import { normaliserSite, normaliserVitrine, raisonNonAffichable, trier, vuePublique } from '../helper.vitrine'

describe('vitrine des partenaires', () => {
    it('site web : https ajouté, adresses dangereuses refusées', () => {
        expect(normaliserSite('equitybank.cd')).toBe('https://equitybank.cd/')
        expect(normaliserSite('http://www.exemple.org/a?b=1')).toBe('http://www.exemple.org/a?b=1')
        for (const x of ['javascript:alert(1)', 'data:text/html,x', 'https://moi:secret@exemple.org', 'pas un site', 'localhost', 'http://127.0.0.1']) expect(normaliserSite(x)).toBeNull()
    })
    it('champs : nettoyés, champs inconnus ignorés', () => {
        const { champs } = normaliserVitrine({ nom_affiche: '  Banque   Test ', phone_public: '0991 234 567', position: '2', email_public: '', en_ligne: true, logo: 'x', id: 9 })
        expect(champs).toEqual({ nom_affiche: 'Banque Test', presentation: null, site_web: null, phone_public: '0991234567', email_public: null, adresse: null, position: 2 })
        expect(normaliserVitrine({ nom_affiche: '' }).erreur).toMatch(/nom/)
        expect(normaliserVitrine({ nom_affiche: 'AB', site_web: 'javascript:x' }).erreur).toMatch(/site/)
        expect(normaliserVitrine({ nom_affiche: 'AB', email_public: 'x' }).erreur).toMatch(/email/)
        expect(normaliserVitrine({ nom_affiche: 'AB', phone_public: '12' }).erreur).toMatch(/téléphone/)
        expect(normaliserVitrine({ nom_affiche: 'AB', position: '-1' }).erreur).toMatch(/position/)
    })
    it('affichable : fiche active et logo', () => {
        expect(raisonNonAffichable({ statut: 'active' }, { logo: 'l' })).toBeNull()
        expect(raisonNonAffichable({ statut: 'active' }, null)).toMatch(/logo/)
        for (const statut of ['en_attente', 'inactive', 'rejetee']) expect(raisonNonAffichable({ statut }, { logo: 'l' })).toMatch(/pas actif/)
        expect(raisonNonAffichable(null, { logo: 'l' })).toMatch(/existe plus/)
    })
    it('vue publique sans donnée interne, tri par position puis nom', () => {
        const v = vuePublique('banque', { id: 3, nom: 'B', type: 'Banque', statut: 'active', description: 'note interne', email: 'interne@x.cd' } as any, { logo: 'l', modifie_par: 1 })
        expect(JSON.stringify(v)).not.toMatch(/interne|modifie_par|statut/)
        expect(trier([{ nom: 'Zed', position: null }, { nom: 'Eau', position: null }, { nom: 'Bio', position: 5 }]).map((x) => x.nom)).toEqual(['Bio', 'Eau', 'Zed'])
    })
})
