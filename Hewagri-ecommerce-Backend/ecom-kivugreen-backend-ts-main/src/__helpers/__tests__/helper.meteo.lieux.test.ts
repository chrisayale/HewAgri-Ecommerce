import { distinguer, essaisLieu, estVilleOuTerritoire, lieuxDistincts, replisLieu } from '../helper.meteo'

const l = (id: string, nom: string, lat: number, lon: number) => ({ id, nom, lat, lon })
describe('choix du lieu', () => {
    it("essaie le lieu puis le territoire, dans les deux sens", () => {
        expect(essaisLieu('Masisi, Kitchanga')).toEqual([['Masisi', 'Kitchanga'], ['Kitchanga', 'Masisi']])
        expect(essaisLieu('Kitchanga Masisi')).toEqual([['Kitchanga Masisi', ''], ['Kitchanga', 'Masisi'], ['Masisi', 'Kitchanga']])
        expect(essaisLieu('Goma')).toEqual([['Goma', '']])
        expect(replisLieu('Kitchanga, Masisi')).toEqual(['Masisi', 'Kitchanga']); expect(replisLieu('Goma')).toEqual([])
        expect(estVilleOuTerritoire('masisi', { id: 'territoire-1', nom: 'Masisi' })).toBe(true); expect(estVilleOuTerritoire('masisi', { id: 'village-1', nom: 'Masisi' })).toBe(false)
    })
    it('distingue deux choix écrits pareil', () => {
        const v = (lat: number, detail = 'Village, Masisi') => ({ id: 'v', nom: 'Karambi', detail, lat, lon: 29.04 })
        expect(distinguer([v(-1.3), v(-1.1), v(-1, 'Village, Rutshuru')]).map((x) => x.detail)).toEqual(['Village, Masisi, à 30 km au nord de Sake', 'Village, Masisi, à 52 km au nord de Sake', 'Village, Rutshuru'])
    })
    it('réunit la même localité, garde les homonymes éloignés', () => {
        const r = lieuxDistincts('Kitchanga', [l('groupement-1', 'Kitshanga', -1.2, 29), l('village-1', 'Kitchanga', -1.22, 29.05), l('village-2', 'Kitchanga', -4, 27), l('village-3', 'Kitchangani', -5, 20)])
        expect(r.map((x) => x.id)).toEqual(['groupement-1', 'village-2'])
    })
    it("une ville ou un territoire exact l'emporte ; sans nom exact, tout est proposé", () => {
        expect(lieuxDistincts('goma', [l('ville-goma', 'Goma', -1.68, 29.22), l('village-9', 'Goma', 2, 22)]).map((x) => x.id)).toEqual(['ville-goma'])
        expect(lieuxDistincts('kib', [l('village-1', 'Kibati', -1, 29), l('village-2', 'Kibumba', -1, 29)])).toHaveLength(2)
        expect(lieuxDistincts('x', [])).toEqual([])
    })
})
