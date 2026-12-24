import { idsParcellesDemandees, preparerRepartition, regrouperProductions, repartirAuProrata, ParcelleConnue } from '../helper.productionparcelles'

const connues = new Map<number, ParcelleConnue>([
    [1, { id: 1, id_user: 42, code_parcelle: 'M42-PAR-001', superficie_ha: '1.0000' }],
    [2, { id: 2, id_user: 42, code_parcelle: 'M42-PAR-002', superficie_ha: '3.0000' }],
    [9, { id: 9, id_user: 77, code_parcelle: 'M77-PAR-001', superficie_ha: '1.0000' }],
])
const preparer = (parcelles: any, qte = 100) => preparerRepartition({ qte, id_member: 42, parcelles, connues })

describe('helper.productionparcelles', () => {
    it('prorata : la somme des parts vaut toujours la quantité, sans part négative', () => {
        expect(repartirAuProrata(100, [1, 3])).toEqual([25, 75])
        for (const [q, s] of [[10, [1, 1, 1]], [0.01, [1, 1, 1, 1]], [33.33, [0.2, 7, 1.3]]] as Array<[number, number[]]>) {
            const parts = repartirAuProrata(q, s)
            expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(q, 6)
            expect(Math.min(...parts)).toBeGreaterThanOrEqual(0)
        }
    })
    it('prorata : parts égales si une surface manque', () => expect(repartirAuProrata(10, [4, null])).toEqual([5, 5]))

    it('une seule parcelle porte toute la quantité', () => {
        expect(preparer([{ id_parcelle: 1 }]).lignes).toEqual([{ id_parcelle: 1, code_parcelle: 'M42-PAR-001', qte: 100, repartition: 'saisie' }])
    })
    it('plusieurs parcelles : quantités saisies, ou estimées selon la surface', () => {
        expect(preparer([{ id_parcelle: 1, qte: 60 }, { id_parcelle: 2, qte: 40 }]).lignes.map((l) => [l.qte, l.repartition])).toEqual([[60, 'saisie'], [40, 'saisie']])
        expect(preparer([{ id_parcelle: 1 }, { id_parcelle: 2 }]).lignes.map((l) => [l.qte, l.repartition])).toEqual([[25, 'estimee'], [75, 'estimee']])
    })
    it('tolère les décimales (0,1 + 0,2 = 0,3)', () => {
        expect(preparer([{ id_parcelle: 1, qte: 0.1 }, { id_parcelle: 2, qte: 0.2 }], 0.3).erreur).toBeUndefined()
    })
    it.each([
        ['parcelle d’un autre membre', [{ id_parcelle: 9 }], /n’appartient pas/],
        ['parcelle inconnue', [{ id_parcelle: 555 }], /n’appartient pas/],
        ['doublon', [{ id_parcelle: 1, qte: 50 }, { id_parcelle: 1, qte: 50 }], /deux fois/],
        ['somme différente', [{ id_parcelle: 1, qte: 60 }, { id_parcelle: 2, qte: 60 }], /ne correspondent pas/],
        ['quantité partielle', [{ id_parcelle: 1, qte: 60 }, { id_parcelle: 2 }], /ou d’aucune/],
        ['quantité négative', [{ id_parcelle: 1, qte: 110 }, { id_parcelle: 2, qte: -10 }], /supérieure à 0/],
        ['format invalide', 'x', /invalide/],
    ])('refuse : %s', (_n, p, attendu) => {
        const r = preparer(p)
        expect(r.erreur).toMatch(attendu)
        expect(r.lignes).toEqual([])
    })
    it('champ absent (ancienne application mobile) : accepté, sans origine', () => expect(preparer(undefined)).toEqual({ lignes: [] }))
    it('identifiants demandés : uniques et valides', () => {
        expect(idsParcellesDemandees([{ parcelles: [{ id_parcelle: 1 }, { id_parcelle: '2' }] }, { parcelles: [{ id_parcelle: 1 }, { id_parcelle: 'x' }] }, {}, null])).toEqual([1, 2])
    })
    it('une parcelle donne plusieurs produits, cumulés par saison', () => {
        const base = { id_parcelle: 1, id_historique: 1, id_unite: 1, campagne: 'A', annee: 2026 }
        const r = regrouperProductions([
            { ...base, id_produit: 7, qte: '10.50', createdAt: '2026-10-01' }, { ...base, id_produit: 7, qte: '4.50', repartition: 'estimee', createdAt: '2026-10-05' },
            { ...base, id_produit: 8, qte: 3, createdAt: '2026-10-02' }, { ...base, id_produit: 7, qte: 1, campagne: 'B', createdAt: '2026-03-01' },
        ], new Map([[7, 'Maïs'], [8, 'Haricot']]), new Map([[1, 'kg']])).get(1)!
        expect(r.map((x) => [x.produit, x.qte, x.campagne, x.livraisons, x.estimee])).toEqual([['Maïs', 15, 'A', 2, true], ['Haricot', 3, 'A', 1, false], ['Maïs', 1, 'B', 1, false]])
    })
})
