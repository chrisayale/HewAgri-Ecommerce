import { calculerTransport } from '../helper.transport'
import { resoudreTrajets } from '../helper.centres'
import {
    chiffrerTrajets, cleLieu, delaiEnJours, grouperParDepart, lieuxDistincts, lireChoixTransporteurs, lireIdsServices,
    nombreSacs, optionsTransport, prixTrajetCdf, tarifsSurReseau,
} from '../helper.trajets'

const goma = { id: 1, ville: 'Goma', est_entrepot: true, nom_entrepot: 'Entrepôt Goma', adresse_entrepot: 'Av. du Lac', prix_kg: 50, forfait_entrepot: 0, forfait_proximite: 5000, forfait_domicile: 10000, delai_min_jours: 1, delai_max_jours: 2 }
const trajet = (depart: string, arrivee: string, prix: number, unite: 'kg' | 'sac' = 'kg', extra: any = {}) =>
    ({ depart, arrivee, prix, unite, devise: 'CDF' as const, delai: 2, delai_unite: 'jour' as const, ...extra })

// Réseau de l'admin : centres (nom, ville, adresse exacte) et trajets centre → ville.
const centre = (id: number, nom: string, ville: string, actif = true) => ({ id, nom, type: 'collecte' as const, ville, adresse: `Adresse ${nom}`, actif })
const centres = [centre(1, 'Centre de Mutwanga', 'Beni'), centre(2, 'Centre de Butembo', 'Butembo'), centre(3, 'Centre de Kabare', 'Bukavu'), centre(4, 'Centre de Goma', 'Goma'), centre(5, 'Quai de Goma', 'Goma')]
const reseau = resoudreTrajets({
    centres, zones: [goma],
    trajets: [
        { id: 1, id_centre_depart: 1, id_zone_arrivee: 1, id_centre_arrivee: null, delai: 2, delai_unite: 'jour', actif: true },
        { id: 2, id_centre_depart: 2, id_zone_arrivee: 1, id_centre_arrivee: 5, delai: 1, delai_unite: 'jour', actif: true },
        { id: 3, id_centre_depart: 3, id_zone_arrivee: 1, id_centre_arrivee: null, delai: 3, delai_unite: 'jour', actif: false },
    ],
})
// Les transporteurs ne fixent que leur prix sur un trajet de l'admin (id_trajet).
const tarif = (id_trajet: number, prix: number, unite: 'kg' | 'sac' = 'kg') => ({ ...trajet('?', '?', prix, unite, { delai: 99 }), id_trajet })
const transporteurs = tarifsSurReseau([
    { id: 10, nom: 'Kivu Trans', phone: '0810000001', trajets: [tarif(1, 120), tarif(2, 90)] },
    { id: 11, nom: 'Lac Express', phone: null, trajets: [tarif(1, 100), tarif(3, 1)] },
    { id: 12, nom: 'Sacs & Co', trajets: [tarif(1, 15000, 'sac'), trajet('Beni', 'Goma', 1)] },
], reseau)

describe('helper.trajets - réseau de l\'admin', () => {
    it('résout les trajets : libellés, lieu de déchargement, délai', () => {
        expect(reseau.map((t) => [t.id, t.depart, t.arrivee, t.lieu_arrivee, t.delai_libelle, t.actif])).toEqual([
            [2, 'Centre de Butembo', 'Goma', 'Quai de Goma', '1 jour', true],
            [3, 'Centre de Kabare (Bukavu)', 'Goma', 'Entrepôt Goma', '3 jours', false],
            [1, 'Centre de Mutwanga (Beni)', 'Goma', 'Entrepôt Goma', '2 jours', true],
        ])
    })

    it('garde seulement les prix posés sur un trajet actif ; départ, arrivée et délai viennent de l\'admin', () => {
        expect(transporteurs.map((t) => t.trajets.map((x) => x.id_trajet))).toEqual([[1, 2], [1], [1]])
        expect(transporteurs[0].trajets[1]).toMatchObject({ depart: 'Centre de Butembo', arrivee: 'Goma', delai: 1, adresse_depart: 'Adresse Centre de Butembo', remise: 'Quai de Goma, Adresse Quai de Goma' })
    })

    it('un trajet mis en pause par le transporteur (pas de véhicule) n\'est plus proposé', () => {
        const t = tarifsSurReseau([
            { id: 20, nom: 'Pause', trajets: [{ ...tarif(1, 100), actif: false, motif_pause: 'pas_de_vehicule' }, { ...tarif(2, 80), actif: true }] },
        ], reseau)
        expect(t[0].trajets.map((x) => x.id_trajet)).toEqual([2])
    })
})

describe('helper.trajets - lieux', () => {
    it('compare les lieux sans accents, casse ni suffixe', () => {
        expect(cleLieu('Béni')).toBe('beni')
        expect(cleLieu('Goma - Entrepôt Central')).toBe('goma')
        expect(cleLieu('  ')).toBe('')
        expect(lieuxDistincts(['goma', 'Goma', 'Béni', 'beni', '', null])).toEqual(['Béni', 'Goma'])
    })

    it('convertit les délais en jours', () => {
        expect(delaiEnJours({ delai: 12, delai_unite: 'heure' })).toBe(1)
        expect(delaiEnJours({ delai: 2, delai_unite: 'semaine' })).toBe(14)
        expect(delaiEnJours({ delai: 1, delai_unite: 'mois' })).toBe(30)
        expect(delaiEnJours({})).toBe(0)
    })
})

describe('helper.trajets - prix d\'un trajet', () => {
    it('au kg, au sac (sacs vendus + reste ramené en sacs de 100 kg), en USD converti', () => {
        const colis = [{ id_emballage: 3, qte: 2, poids_kg: 170 }, { qte: 150, poids_kg: 150 }]
        expect(nombreSacs(colis)).toBe(4)
        expect(prixTrajetCdf({ trajet: trajet('A', 'B', 100), colis, taux: 2800 }).prix_cdf).toBe(32000)
        expect(prixTrajetCdf({ trajet: trajet('A', 'B', 5000, 'sac'), colis, taux: 2800 }).prix_cdf).toBe(20000)
        expect(prixTrajetCdf({ trajet: { ...trajet('A', 'B', 2, 'sac'), devise: 'USD' }, colis, taux: 2800 }).prix_cdf).toBe(22400)
    })

    it('propose les transporteurs du trajet, du moins cher au plus cher', () => {
        const o = optionsTransport({ id_centre: 1, id_zone: 1, transporteurs, colis: [{ qte: 100, poids_kg: 100 }], taux: 2800 })
        expect(o.map((x) => [x.transporteur, x.prix_cdf, x.delai_jours, x.id_trajet])).toEqual([
            ['Lac Express', 10000, 2, 1], ['Kivu Trans', 12000, 2, 1], ['Sacs & Co', 15000, 2, 1],
        ])
        // Trajet désactivé par l'admin : plus aucun transporteur proposé.
        expect(optionsTransport({ id_centre: 3, id_zone: 1, transporteurs, colis: [], taux: 1 })).toEqual([])
    })
})

describe('helper.trajets - commande multi-coopératives', () => {
    const ligne = (id: number, c: number | null, cooperative: string, kg: number) => {
        const ce = centres.find((x) => x.id === c)
        return { id, id_centre: c, ville: ce?.ville ?? null, origine: ce ? reseau.find((t) => t.id_centre_depart === c)?.depart ?? ce.nom : null, cooperative, colis: { qte: kg, poids_kg: kg } }
    }
    const lignes = [
        ligne(1, 1, 'COOPA', 100), ligne(2, 1, 'COOPB', 50), ligne(3, 2, 'COOPC', 10),
        ligne(4, 3, 'COOPD', 20), ligne(5, null, 'COOPE', 4), ligne(6, 4, 'COOPF', 1),
    ]

    it('un trajet par lieu de collecte, chacun avec son mode, son prix et son délai', () => {
        const groupes = grouperParDepart(lignes)
        expect(groupes.map((g) => [g.id_centre, g.ids_lignes])).toEqual([[1, [1, 2]], [2, [3]], [3, [4]], [null, [5]], [4, [6]]])
        const seg = chiffrerTrajets({ zone: goma, groupes, transporteurs, taux: 2800 })

        expect(seg[0]).toMatchObject({ cle: 'c1', mode: 'transporteur', montant_cdf: 15000, choisi: { transporteur: 'Lac Express', adresse_depart: 'Adresse Centre de Mutwanga' }, delai_libelle: '2 jours' })
        expect(seg[1]).toMatchObject({ mode: 'transporteur', montant_cdf: 900, choisi: { transporteur: 'Kivu Trans' }, delai_libelle: '1 jour' })
        // Aucun transporteur Bukavu → Goma : tarif KivuGreen de la ville (50 CDF/kg).
        expect(seg[2]).toMatchObject({ mode: 'kivugreen', montant_cdf: 1000, delai: { min: 1, max: 2 } })
        expect(seg[2].motif).toMatch(/Aucun transporteur/)
        expect(seg[3]).toMatchObject({ mode: 'kivugreen', montant_cdf: 200 })
        expect(seg[3].motif).toMatch(/Centre de collecte non choisi \(COOPE\)/)
        expect(seg[4]).toMatchObject({ mode: 'sur_place', montant_cdf: 0 })
    })

    it('applique le transporteur choisi par le client, sinon le moins cher', () => {
        const groupes = grouperParDepart(lignes.slice(0, 2))
        const choisi = chiffrerTrajets({ zone: goma, groupes, transporteurs, choix: lireChoixTransporteurs({ c1: '12' }), taux: 1 })[0]
        expect(choisi).toMatchObject({ montant_cdf: 30000, choisi: { id_transporteur: 12 }, delai_libelle: '2 jours' })
        const inconnu = chiffrerTrajets({ zone: goma, groupes, transporteurs, choix: { c1: 999 }, taux: 1 })[0]
        expect(inconnu.choisi?.id_transporteur).toBe(11)
    })

    it('total = trajets + remise + services (kg, sac, forfait) ; délai = trajet le plus long', () => {
        const segments = chiffrerTrajets({ zone: goma, groupes: grouperParDepart(lignes.slice(0, 4)), transporteurs, taux: 1 })
        const colis = lignes.slice(0, 4).map((l) => l.colis)
        const r = calculerTransport({
            zone: goma, modalite: 'proximite', poids_kg: 180, colis, segments,
            services: [
                { id: 1, type: 'Chargement', frais_livraison: 10, unite_tarif: 'kg' },
                { id: 2, type: 'Déchargement', frais_livraison: 500, unite_tarif: 'sac' },
                { id: 3, type: 'Emballage', frais_livraison: 2000, unite_tarif: 'forfait' },
            ],
        })
        expect(r.disponible).toBe(true)
        // 15000 + 900 + 1000 (trajets) + 5000 (proximité) + 1800 + 2 sacs de 100 kg × 500 + 2000 (services)
        expect(r.total_cdf).toBe(26700)
        expect(r.delai).toEqual({ min: 2, max: 2 })
        expect(r.lignes.filter((l) => l.code === 'service').map((l) => l.montant_cdf)).toEqual([1800, 1000, 2000])
    })
})

describe('helper.trajets - entrées client', () => {
    it('nettoie les choix et les services', () => {
        expect(lireChoixTransporteurs({ 'Béni': '12', Goma: 'x', Butembo: -1 })).toEqual({ beni: 12 })
        expect(lireChoixTransporteurs('nope')).toEqual({})
        expect(lireIdsServices(['3', 3, 'a', 0, 5])).toEqual([3, 5])
        expect(lireIdsServices(undefined)).toEqual([])
        expect(lireIdsServices(7)).toEqual([7])
    })
})

import { messageTransporteur, trajetsANotifier, trajetsFiges } from '../helper.trajets'

describe('helper.trajets - notification du transporteur', () => {
    const t = { origine: 'Beni', destination: 'Goma', mode: 'transporteur' as const, cooperatives: ['COOP Beni'], id_transporteur: 21, transporteur: 'Kivu Trans', telephone_transporteur: '0810000009', montant_cdf: 8000, calcul: '100 kg × 80 CDF/kg', delai_libelle: '2 jours', poids_kg: 100 }

    it('ne retient que les trajets confiés à un transporteur joignable et pas encore prévenu', () => {
        const trajets = trajetsFiges(JSON.stringify({ trajets: [
            t,
            { ...t, transporteur_prevenu_le: '2026-12-21T10:00:00Z' },
            { ...t, mode: 'kivugreen', telephone_transporteur: null },
            { ...t, telephone_transporteur: '12' },
        ] }))
        expect(trajetsANotifier(trajets)).toEqual([0])
        expect(trajetsFiges(null)).toEqual([])
        expect(trajetsFiges('{oops')).toEqual([])
    })

    it('donne le trajet, le chargement, le prix convenu, le délai et le lieu de remise', () => {
        const m = messageTransporteur({ trajet: t, transaction: 'TRX-42', remise: 'Entrepôt Goma' })
        expect(m).toContain('réf. TRX-42')
        expect(m).toContain('Beni → Goma, 100 kg')
        expect(m).toContain('Enlèvement : Beni (COOP Beni)')
        expect(messageTransporteur({ trajet: { ...t, adresse_depart: 'Av. Mutwanga 3', remise: 'Quai de Goma, Av. du Port' }, transaction: 'X', remise: 'Entrepôt Goma' }))
            .toContain('Enlèvement : Beni, Av. Mutwanga 3 (COOP Beni).')
        expect(m).toContain('Prix convenu : 8 000 CDF (100 kg × 80 CDF/kg), délai 2 jours')
        expect(m).toContain('Déchargement : Entrepôt Goma')
        expect(messageTransporteur({ trajet: { ...t, remise: 'Quai de Goma, Av. du Port' }, transaction: 'X', remise: 'Entrepôt Goma' })).toContain('Déchargement : Quai de Goma, Av. du Port.')
    })
})
