import { conditionnementProduit, dimensionsEmballage, normaliserEmballage } from '../helper.emballage'

const sacRouge = { id: 1, nom: 'Sac bande rouge', type: 'sac', repere: 'Bande rouge', couleur: '#d62828', longueur_cm: 70, largeur_cm: 120, capacite_kg: 170 }

describe('helper.emballage', () => {
    it('normalise un sac à bande et déduit son nom du repère', () => {
        const { emballage, erreur } = normaliserEmballage({ type: 'sac', repere: 'Bande rouge', capacite_kg: '170', couleur: '#D62828', longueur_cm: '70', largeur_cm: '' })
        expect(erreur).toBeUndefined()
        expect(emballage).toMatchObject({ nom: 'Sac bande rouge', capacite_kg: 170, couleur: '#d62828', longueur_cm: 70, largeur_cm: null })
    })

    it('refuse une capacité absente, une couleur ou un type invalides', () => {
        expect(normaliserEmballage({ nom: 'Sac', capacite_kg: '' }).erreur).toMatch(/capacité/)
        expect(normaliserEmballage({ nom: 'Sac', capacite_kg: 10, couleur: 'rouge' }).erreur).toMatch(/couleur/)
        expect(normaliserEmballage({ nom: 'X', type: 'fût', capacite_kg: 10 }).erreur).toMatch(/Type/)
    })

    it('formate les dimensions', () => {
        expect(dimensionsEmballage(sacRouge)).toBe('70 × 120 cm')
        expect(dimensionsEmballage({ longueur_cm: 40, largeur_cm: 30.5, hauteur_cm: 25 })).toBe('40 × 30,5 × 25 cm')
        expect(dimensionsEmballage({})).toBeNull()
    })

    it('vend par emballage : unité = sac, poids net propre au produit', () => {
        const c = conditionnementProduit({ equivalence_kg: 165 }, sacRouge, { unity: 'kg' })
        expect(c).toMatchObject({ par_emballage: true, unite: 'Sac bande rouge', poids_kg: 165 })
        expect(c.emballage?.dimensions).toBe('70 × 120 cm')
        // equivalence_kg par défaut (1) => capacité nominale de l'emballage
        expect(conditionnementProduit({ equivalence_kg: 1 }, sacRouge).poids_kg).toBe(170)
    })

    it("sans emballage : unité de mesure de base", () => {
        expect(conditionnementProduit({ equivalence_kg: 1 }, null, { unity: 'kg', equival_kgs: 1 })).toMatchObject({ par_emballage: false, unite: 'kg', poids_kg: 1, emballage: null })
    })
})
