import { agregerApportsParMembre, libellesCultures, libellesTypesAgriculture } from '../helper.profilmembre'

it('traduit les cultures et types d’agriculture déclarés', () => {
    expect(libellesCultures('["mais","cafe","mais"]')).toEqual(['Maïs', 'Café'])
    expect(libellesCultures(['manioc', { id: 'riz' }, 'sorgho'])).toEqual(['Manioc', 'Riz', 'Sorgho'])
    expect(libellesCultures(null)).toEqual([])
    expect(libellesTypesAgriculture(['pluviale', 'agro_foresterie'])).toEqual(['Agriculture pluviale', 'Agro foresterie'])
})

it('agrège les apports par membre : kg seulement pour kg / tonne, produits les plus apportés', () => {
    const r = agregerApportsParMembre([
        { user: 7, qte: 2, unite: 'Tonne', produit: 'Maïs', createdAt: '2026-12-01T00:00:00Z' },
        { user: 7, qte: 100, unite: 'kg', produit: 'Maïs', createdAt: '2026-12-10T00:00:00Z' },
        { user: 7, qte: 3, unite: 'sac', produit: 'Café', createdAt: '2026-12-05T00:00:00Z' },
        { user: 8, qte: 0, unite: 'kg', produit: 'Riz' },
        { user: null, qte: 5, unite: 'kg', produit: 'Riz' },
    ])
    expect(r[7]).toEqual({
        apports: 3, production_kg: 2100, premier_apport: '2026-12-01T00:00:00.000Z', dernier_apport: '2026-12-10T00:00:00.000Z', produits: ['Maïs', 'Café'],
        par_produit: [
            { produit: 'Maïs', unite: 'kg', quantite: 100, apports: 1 },
            { produit: 'Café', unite: 'sac', quantite: 3, apports: 1 },
            { produit: 'Maïs', unite: 'Tonne', quantite: 2, apports: 1 },
        ],
    })
    expect(r[8]).toBeUndefined()
})
