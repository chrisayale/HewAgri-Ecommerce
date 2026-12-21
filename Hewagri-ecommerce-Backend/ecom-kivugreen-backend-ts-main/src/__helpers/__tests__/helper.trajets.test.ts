import { calculerTransport } from '../helper.transport'
import {
    chiffrerTrajets, cleLieu, delaiEnJours, grouperParDepart, lieuxDistincts, lireChoixTransporteurs, lireIdsServices,
    nombreSacs, optionsTransport, prixTrajetCdf, TransporteurTrajets,
} from '../helper.trajets'

const goma = { id: 1, ville: 'Goma', est_entrepot: true, prix_kg: 50, forfait_entrepot: 0, forfait_proximite: 5000, forfait_domicile: 10000, delai_min_jours: 1, delai_max_jours: 2 }
const trajet = (depart: string, arrivee: string, prix: number, unite: 'kg' | 'sac' = 'kg', extra: any = {}) =>
    ({ depart, arrivee, prix, unite, devise: 'CDF' as const, delai: 2, delai_unite: 'jour' as const, ...extra })

const transporteurs: TransporteurTrajets[] = [
    { id: 10, nom: 'Kivu Trans', phone: '0810000001', trajets: [trajet('Beni', 'Goma', 120), trajet('Butembo', 'Goma', 90, 'kg', { delai: 1 })] },
    { id: 11, nom: 'Lac Express', phone: null, trajets: [trajet('Béni', 'goma - entrepôt', 100, 'kg', { delai: 3 })] },
    { id: 12, nom: 'Sacs & Co', trajets: [trajet('Beni', 'Goma', 15000, 'sac', { delai: 1, delai_unite: 'semaine' })] },
]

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
        const o = optionsTransport({ origine: 'Beni', destination: 'Goma', transporteurs, colis: [{ qte: 100, poids_kg: 100 }], taux: 2800 })
        expect(o.map((x) => [x.transporteur, x.prix_cdf, x.delai_jours])).toEqual([
            ['Lac Express', 10000, 3], ['Kivu Trans', 12000, 2], ['Sacs & Co', 15000, 7],
        ])
        expect(optionsTransport({ origine: 'Bukavu', destination: 'Goma', transporteurs, colis: [], taux: 1 })).toEqual([])
    })
})

describe('helper.trajets - commande multi-coopératives', () => {
    const lignes = [
        { id: 1, origine: 'Beni', cooperative: 'COOPA', colis: { qte: 100, poids_kg: 100 } },
        { id: 2, origine: 'béni', cooperative: 'COOPB', colis: { qte: 50, poids_kg: 50 } },
        { id: 3, origine: 'Butembo', cooperative: 'COOPC', colis: { qte: 10, poids_kg: 10 } },
        { id: 4, origine: 'Bukavu', cooperative: 'COOPD', colis: { qte: 20, poids_kg: 20 } },
        { id: 5, origine: null, cooperative: 'COOPE', colis: { qte: 4, poids_kg: 4 } },
        { id: 6, origine: 'Goma', cooperative: 'COOPF', colis: { qte: 1, poids_kg: 1 } },
    ]

    it('un trajet par lieu de collecte, chacun avec son mode, son prix et son délai', () => {
        const groupes = grouperParDepart(lignes)
        expect(groupes.map((g) => [g.origine, g.ids_lignes])).toEqual([['Beni', [1, 2]], ['Butembo', [3]], ['Bukavu', [4]], [null, [5]], ['Goma', [6]]])
        const seg = chiffrerTrajets({ zone: goma, groupes, transporteurs, taux: 2800 })

        expect(seg[0]).toMatchObject({ mode: 'transporteur', montant_cdf: 15000, choisi: { transporteur: 'Lac Express' }, delai_libelle: '3 jours' })
        expect(seg[1]).toMatchObject({ mode: 'transporteur', montant_cdf: 900, choisi: { transporteur: 'Kivu Trans' }, delai_libelle: '1 jour' })
        // Aucun transporteur Bukavu → Goma : tarif KivuGreen de la ville (50 CDF/kg).
        expect(seg[2]).toMatchObject({ mode: 'kivugreen', montant_cdf: 1000, delai: { min: 1, max: 2 } })
        expect(seg[2].motif).toMatch(/Aucun transporteur/)
        expect(seg[3]).toMatchObject({ mode: 'kivugreen', montant_cdf: 200 })
        expect(seg[3].motif).toMatch(/Lieu de collecte non renseigné \(COOPE\)/)
        expect(seg[4]).toMatchObject({ mode: 'sur_place', montant_cdf: 0 })
    })

    it('applique le transporteur choisi par le client, sinon le moins cher', () => {
        const groupes = grouperParDepart(lignes.slice(0, 2))
        const choisi = chiffrerTrajets({ zone: goma, groupes, transporteurs, choix: { beni: 12 }, taux: 1 })[0]
        expect(choisi).toMatchObject({ montant_cdf: 30000, choisi: { id_transporteur: 12 }, delai_libelle: '1 semaine' })
        const inconnu = chiffrerTrajets({ zone: goma, groupes, transporteurs, choix: { beni: 999 }, taux: 1 })[0]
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
        expect(r.delai).toEqual({ min: 3, max: 3 })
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
        expect(m).toContain('Enlèvement : COOP Beni')
        expect(m).toContain('Prix convenu : 8 000 CDF (100 kg × 80 CDF/kg), délai 2 jours')
        expect(m).toContain('Remise : Entrepôt Goma')
    })
})
