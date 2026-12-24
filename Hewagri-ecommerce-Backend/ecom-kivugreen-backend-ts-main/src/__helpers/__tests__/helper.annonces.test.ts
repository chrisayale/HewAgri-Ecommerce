import {
    ajouterMois, calculerPeriode, normaliserAnnonce, normaliserCultures, normaliserDemandeAnnonceur, normaliserTarifVisibilite,
    normaliserTarifsLocation, raisonNonPublicible, statutEffectif,
} from '../helper.annonces'

const contour = [[-1.6, 29.2], [-1.6, 29.202], [-1.602, 29.202], [-1.602, 29.2]]
const parcelle = {
    type: 'parcelle', operation: 'location', titre: 'Champ de maïs à Rutshuru', devise: 'usd', tarifs_location: [{ quantite: 2, unite: 'saison', prix: '180' }, { quantite: 1, unite: 'saison', prix: 100 }],
    id_province: 1, adresse: 'Kiwanja', phone_contact: '0991234567', superficie_ha: 99, gps_polygone: contour, cultures: [{ id: 'mais', reussie: true }, { id: 'inconnue' }], details: { acces_eau: 'riviere', titre_parcelle: 'x' },
}
const tracteur = {
    type: 'materiel', operation: 'location', titre: 'Tracteur 75 CV', devise: 'USD', categorie_materiel: 'tracteur', id_province: 1, adresse: 'Goma', phone_contact: '+243991234567',
    tarifs_location: [{ quantite: 1, unite: 'mois', prix: 2500 }, { quantite: 2, unite: 'heure', prix: 55 }, { quantite: 1, unite: 'heure', prix: 30 }, { quantite: 1, unite: 'semaine', prix: 900 }, { quantite: 1, unite: 'jour', prix: 200 }],
    details: { marque: 'Massey', annee: '2018', avec_operateur: true },
}

describe('helper.annonces', () => {
    it('parcelle : la surface vient du contour GPS, pas du formulaire ; cultures inconnues écartées', () => {
        const { champs } = normaliserAnnonce(parcelle)
        expect(champs!.superficie_mesuree).toBe(true)
        expect(champs!.superficie_ha).toBeGreaterThan(4.8)
        expect(champs!.superficie_ha).toBeLessThan(5.1)
        expect(champs!.cultures).toEqual([{ id: 'mais', reussie: true }])
        expect(champs!.details).toMatchObject({ acces_eau: 'riviere', titre_parcelle: null })
        expect(champs!.tarifs_location).toEqual([{ quantite: 1, unite: 'saison', prix: 100 }, { quantite: 2, unite: 'saison', prix: 180 }])
        expect(champs!.prix).toBe(100)
    })
    it('parcelle sans contour : surface déclarée obligatoire ; « autre » culture acceptée seule', () => {
        const base = { ...parcelle, gps_polygone: [], cultures: [], culture_autre: 'Moringa' }
        expect(normaliserAnnonce({ ...base, superficie_ha: '1,5' }).champs).toMatchObject({ superficie_ha: 1.5, superficie_mesuree: false, culture_autre: 'Moringa' })
        expect(normaliserAnnonce({ ...base, superficie_ha: '' }).erreur).toMatch(/surface/)
        expect(normaliserAnnonce({ ...base, superficie_ha: 1, culture_autre: '' }).erreur).toMatch(/culture/)
    })
    it('contour qui se croise : refusé', () => {
        expect(normaliserAnnonce({ ...parcelle, gps_polygone: [contour[0], contour[2], contour[1], contour[3]] }).erreur).toMatch(/croise/)
    })
    it('matériel : heure, jour, semaine, mois, triés de la plus courte à la plus longue durée', () => {
        const { champs } = normaliserAnnonce(tracteur)
        expect(champs!.tarifs_location.map((t: any) => `${t.quantite}${t.unite}`)).toEqual(['1heure', '2heure', '1jour', '1semaine', '1mois'])
        expect(champs!.details).toMatchObject({ marque: 'Massey', annee: 2018, avec_operateur: true, quantite: 1 })
        expect(champs!.superficie_ha).toBeNull()
    })
    it('vente : prix obligatoire ; durées de location ignorées', () => {
        expect(normaliserAnnonce({ ...tracteur, operation: 'vente' }).erreur).toMatch(/prix de vente/)
        expect(normaliserAnnonce({ ...tracteur, operation: 'vente', prix: '12 500' }).champs).toMatchObject({ prix: 12500, tarifs_location: null })
    })
    it('une annonce déjà payée garde son type et son opération', () => {
        const r = normaliserAnnonce({ ...tracteur, type: 'parcelle', operation: 'vente' }, { type: 'materiel', operation: 'location' })
        expect(r.champs).toMatchObject({ type: 'materiel', operation: 'location' })
    })
    it('tarifs de location : unité, quantité, prix et doublons contrôlés', () => {
        expect(normaliserTarifsLocation('parcelle', [{ quantite: 1, unite: 'heure', prix: 5 }], 'USD').erreur).toBeTruthy()
        expect(normaliserTarifsLocation('materiel', [{ quantite: 1.5, unite: 'heure', prix: 5 }], 'USD').erreur).toMatch(/entier/)
        expect(normaliserTarifsLocation('materiel', [{ quantite: 1, unite: 'heure', prix: 0 }], 'USD').erreur).toMatch(/1 heure/)
        expect(normaliserTarifsLocation('materiel', [{ quantite: 2, unite: 'jour', prix: 5 }, { quantite: 2, unite: 'jour', prix: 6 }], 'USD').erreur).toMatch(/2 jours/)
        expect(normaliserTarifsLocation('materiel', [], 'USD').erreur).toBeTruthy()
        expect(normaliserCultures('pas du json')).toEqual([])
    })
    it('tarif de visibilité : actif seulement avec un prix accepté par le paiement mobile', () => {
        expect(normaliserTarifVisibilite({ mois: 1, prix: 0, devise: 'USD', actif: false }).champs).toBeTruthy()
        expect(normaliserTarifVisibilite({ mois: 1, prix: 0, devise: 'USD', actif: true }).erreur).toMatch(/1 USD/)
        expect(normaliserTarifVisibilite({ mois: 0, prix: 5, devise: 'USD' }).erreur).toBeTruthy()
        expect(normaliserTarifVisibilite({ mois: 3, prix: 12, devise: 'EUR' }).erreur).toBeTruthy()
    })
    it('périodes : mois calendaires, un renouvellement prolonge la visibilité en cours', () => {
        expect(ajouterMois(new Date('2027-01-31T10:00:00Z'), 1).toISOString()).toBe('2027-02-28T10:00:00.000Z')
        const now = new Date('2026-12-24T08:00:00Z')
        expect(calculerPeriode(null, 2, now).fin.toISOString()).toBe('2027-02-24T08:00:00.000Z')
        expect(calculerPeriode('2027-01-10T00:00:00Z', 1, now).fin.toISOString()).toBe('2027-02-10T00:00:00.000Z')
        expect(calculerPeriode('2026-11-10T00:00:00Z', 1, now).debut).toBe(now)
    })
    it('statut affiché', () => {
        const now = new Date('2026-12-24T08:00:00Z'), apres = '2027-01-01', avant = '2026-12-01'
        expect(statutEffectif({ statut: 'publiee', date_expiration: apres }, false, now)).toBe('publiee')
        expect(statutEffectif({ statut: 'publiee', date_expiration: avant }, false, now)).toBe('expiree')
        expect(statutEffectif({ statut: 'publiee', date_expiration: apres, conclue: 1 }, false, now)).toBe('conclue')
        expect(statutEffectif({ statut: 'brouillon' }, true, now)).toBe('en_attente_paiement')
        expect(statutEffectif({ statut: 'suspendue', date_expiration: apres }, true, now)).toBe('suspendue')
        expect(raisonNonPublicible({ statut: 'brouillon', images: [] })).toMatch(/photo/)
        expect(raisonNonPublicible({ statut: 'brouillon', images: ['a'] })).toBeNull()
    })
    it('demande annonceur : contrôles et champ piège', () => {
        expect(normaliserDemandeAnnonceur({ nom: 'Kahindo', phone: '12', activite: 'Tracteurs' }).erreur).toMatch(/téléphone/)
        expect(normaliserDemandeAnnonceur({ nom: 'Kahindo', phone: '0991234567', activite: '' }).erreur).toBeTruthy()
        expect(normaliserDemandeAnnonceur({ nom: 'Kahindo', phone: '0991234567', activite: 'Tracteurs', site_web: 'x' }).robot).toBe(true)
    })
})
