import { libelleCentre, normaliserCentre, normaliserTrajetReseau } from '../helper.centres'

describe('helper.centres - centres définis par l\'administrateur', () => {
    const base = { nom: ' centre de  Mutwanga ', type: 'collecte', ville: 'beni', province: 'nord-Kivu', adresse: ' Av. de la Paix 3, quartier Mutwanga ', telephone: '+243 82 539 1607' }

    it('accepte et nettoie un centre', () => {
        expect(normaliserCentre(base)).toEqual({ centre: {
            nom: 'Centre de Mutwanga', type: 'collecte', ville: 'Beni', province: 'Nord-Kivu',
            adresse: 'Av. de la Paix 3, quartier Mutwanga', telephone: '+243825391607', actif: true,
        } })
        expect(normaliserCentre({ ...base, type: 'dechargement', actif: false }).centre).toMatchObject({ type: 'dechargement', actif: false })
    })
    it('exige un nom, un type connu, une ville et une adresse exacte', () => {
        expect(normaliserCentre({ ...base, nom: '' }).erreur).toMatch(/nom/)
        expect(normaliserCentre({ ...base, type: 'depot' }).erreur).toMatch(/Type de centre/)
        expect(normaliserCentre({ ...base, ville: '' }).erreur).toMatch(/ville ou la cité/)
        expect(normaliserCentre({ ...base, adresse: 'Beni' }).erreur).toMatch(/adresse exacte/)
        expect(normaliserCentre({ ...base, telephone: '12' }).erreur).toMatch(/téléphone/)
    })
    it('affiche le centre avec sa ville sans la répéter', () => {
        expect(libelleCentre({ nom: 'Centre de Mutwanga', ville: 'Beni' })).toBe('Centre de Mutwanga (Beni)')
        expect(libelleCentre({ nom: 'Quai de Goma', ville: 'Goma' })).toBe('Quai de Goma')
        expect(libelleCentre(null)).toBe('')
    })
})

describe('helper.centres - trajets définis par l\'administrateur', () => {
    const base = { id_centre_depart: '3', id_zone_arrivee: 1, delai: '2', delai_unite: 'jour' }
    it('accepte un trajet centre → ville, point de déchargement facultatif', () => {
        expect(normaliserTrajetReseau(base)).toEqual({ trajet: { id_centre_depart: 3, id_zone_arrivee: 1, id_centre_arrivee: null, delai: 2, delai_unite: 'jour', actif: true } })
        expect(normaliserTrajetReseau({ ...base, id_centre_arrivee: '8' }).trajet?.id_centre_arrivee).toBe(8)
    })
    it('refuse un trajet incomplet ou incohérent', () => {
        expect(normaliserTrajetReseau({ ...base, id_centre_depart: '' }).erreur).toMatch(/centre de départ/)
        expect(normaliserTrajetReseau({ ...base, id_zone_arrivee: null }).erreur).toMatch(/ville d'arrivée/)
        expect(normaliserTrajetReseau({ ...base, id_centre_arrivee: 3 }).erreur).toMatch(/différent du centre de départ/)
        expect(normaliserTrajetReseau({ ...base, delai: 0 }).erreur).toMatch(/délai/)
        expect(normaliserTrajetReseau({ ...base, delai_unite: 'an' }).erreur).toMatch(/heures, jours/)
    })
})
