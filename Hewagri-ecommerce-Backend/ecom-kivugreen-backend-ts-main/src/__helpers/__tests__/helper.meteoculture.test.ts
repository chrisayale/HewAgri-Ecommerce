import { conseilsDe, Heure, Jour } from '../helper.meteo'
import { bornesAltitude, choisirVarietes, conseilsCulture, cultureDe, cultureDeParcelle, CULTURES, periodeSemis, saisonDe, Variete } from '../helper.meteoculture'
import { readFileSync } from 'fs'
import { join } from 'path'

const catalogue = JSON.parse(readFileSync(join(__dirname, '../../../catalogues/senasem-2019.json'), 'utf8'))

const jour = (n: number, x: Partial<Jour> = {}): Jour => ({ date: `2027-03-0${n}`, max: 24, min: 14, pluie: 8, vent: 10, hr_jour: 60, ciel: 'pluie', complet: true, et0: 4, ...x })
const heures: Heure[] = Array.from({ length: 48 }, (_, i) => ({ t: i, heure: i % 24, date: `2027-03-0${1 + Math.floor(i / 24)}`, temp: 18, hr: 95, vent: 5, pluie: 0, ciel: 'couvert' }))
const jours = (x: Partial<Jour> = {}) => [1, 2, 3, 4, 5].map((n) => jour(n, x))
const lire = (cle: string, date: string, o: { j?: Jour[], altitude?: number | null, province?: string | null } = {}) => {
    const j = o.j || jours()
    const l = conseilsCulture(cultureDe(cle)!, { base: conseilsDe(heures, j), heures, jours: j, date, altitude: o.altitude === undefined ? 1700 : o.altitude, province: o.province === undefined ? 'Nord-Kivu' : o.province, pluie_forte: 30 })
    return Object.fromEntries(l.map((c) => [c.cle, c]))
}
const varietes = (culture: string): Variete[] => catalogue.varietes.filter((v: any) => v.culture === culture).map((v: any) => ({ nom: v.nom, slug: v.slug, code: v.code, resume: null, images: [], en_vente: false, fiche: v.fiche, offres: 0, a_partir_de: null }))

describe('saison en cours', () => {
    it('suit la date du lieu ; janvier appartient à la saison A de l’année d’avant', () => {
        expect(saisonDe('2026-12-26', 'Nord-Kivu')).toEqual({ code: 'A', nom: 'Saison A', periode: 'septembre 2026 à janvier 2027', validee: true })
        expect(saisonDe('2027-01-31', 'Nord-Kivu').periode).toBe('septembre 2026 à janvier 2027')
        expect(saisonDe('2027-02-01', null)).toMatchObject({ code: 'B', validee: false })
        expect(saisonDe('2027-06-30', null).code).toBe('B'); expect(saisonDe('2027-07-01', null).code).toBe('C'); expect(saisonDe('2027-09-01', null).code).toBe('A')
    })
    it('période de semis : ouverte, bientôt, fermée, et passage à l’année suivante', () => {
        const f = cultureDe('haricot')!.fiche!
        expect(periodeSemis(f, '2027-03-15')).toMatchObject({ etat: 'ouverte', dans: 0 })
        expect(periodeSemis(f, '2027-03-16')).toMatchObject({ etat: 'fermee', debut: '2027-09-01' })
        expect(periodeSemis(f, '2027-02-20')).toMatchObject({ etat: 'bientot', dans: 9 })
        expect(periodeSemis(f, '2026-12-26')).toMatchObject({ etat: 'fermee', debut: '2027-03-01', dit: 'du 1er au 15 mars 2027' })
        expect(periodeSemis(cultureDe('tomate')!.fiche!, '2026-12-26')).toBeNull()
    })
})

describe('conseils par culture', () => {
    it('hors période, la pluie ne suffit pas pour dire de semer', () => {
        expect(lire('mais', '2026-12-26').semis).toMatchObject({ titre: 'Semer le maïs', avis: 'defavorable' })
        expect(lire('haricot', '2027-03-05').semis.avis).toBe('favorable')
        expect(lire('haricot', '2027-03-05', { j: jours({ pluie: 45 }) }).semis.avis).toBe('defavorable')
    })
    it('hors du Nord-Kivu, les dates ne sont pas appliquées et la page le dit', () => {
        const s = lire('mais', '2026-12-26', { province: 'Haut-Katanga' }).semis
        expect(s.avis).toBe('favorable'); expect(s.detail).toMatch(/concernent le Nord-Kivu/); expect(s.resume).not.toMatch(/période/)
    })
    it('climat : température et altitude propres à la culture', () => {
        expect(lire('pomme-de-terre', '2027-03-01').climat.avis).toBe('favorable')
        expect(lire('pomme-de-terre', '2027-03-01', { altitude: 400 }).climat.avis).toBe('prudence')
        expect(lire('mais', '2027-03-01').climat).toMatchObject({ avis: 'prudence', resume: '19 °C en moyenne sur 5 jours : un peu froid. Le maïs préfère environ 25 °C en moyenne.' })
        expect(lire('haricot', '2027-03-01', { altitude: null }).climat.detail).not.toMatch(/ici/)
    })
    it('engrais, récolte et mildiou', () => {
        expect(lire('mais', '2027-03-01', { j: jours({ pluie: 31 }) }).engrais.avis).toBe('defavorable'); expect(lire('mais', '2027-03-01', { j: jours({ pluie: 0 }) }).engrais.avis).toBe('prudence')
        expect(lire('pomme-de-terre', '2027-03-01').recolte.avis).toBe('defavorable'); expect(lire('pomme-de-terre', '2027-03-01', { j: jours({ pluie: 0 }) }).recolte.avis).toBe('favorable')
        expect(lire('tomate', '2027-03-01').maladies.resume).toBe('Temps favorable au mildiou de la tomate.'); expect(lire('mais', '2027-03-01').maladies).toBeUndefined()
    })
    it('sans itinéraire validé, garde les conseils généraux', () => { expect(Object.keys(lire('manioc', '2027-03-01'))).toEqual(conseilsDe(heures, jours()).map((c) => c.cle)) })
    it('sans prévision, ne plante pas', () => { for (const c of CULTURES) expect(Array.isArray(conseilsCulture(c, { base: [], heures: [], jours: [], date: '2027-03-01', altitude: null, province: null, pluie_forte: 30 }))).toBe(true) })
    it('ne donne ni dose de pesticide ni nom de produit', () => { expect(JSON.stringify(CULTURES)).not.toMatch(/dithane|ridomil|rhidomil|actelic|tata/i) })
    it('reconnaît la culture d’une parcelle', () => {
        expect(cultureDeParcelle('patate', null)).toBe('pomme-de-terre'); expect(cultureDeParcelle('banane', null)).toBe('bananier'); expect(cultureDeParcelle('autre', 'Tomates')).toBe('tomate')
        expect(cultureDeParcelle('autre', 'Légumes maraîchers')).toBeNull(); expect(cultureDeParcelle('cafe', null)).toBeNull(); expect(cultureDeParcelle(null, null)).toBeNull()
    })
})

describe('choix des variétés dans le catalogue national', () => {
    it('maïs à Kitchanga : les variétés du Nord-Kivu d’abord, jamais celles d’une autre province', () => {
        const r = choisirVarietes(varietes('Maïs'), { province: 'Nord-Kivu', altitude: 1700 })
        expect(r.rows.map((x) => x.nom)).toContain('Amani'); expect(r.rows.map((x) => x.nom)).not.toContain('Katanga'); expect(r.rows.slice(0, 3).every((x) => x.raisons.length === 2)).toBe(true)
        expect(r.rows[0].raisons).toEqual(['province', 'altitude'])
    })
    it('pomme de terre : respecte l’altitude minimale de chaque fiche', () => {
        const noms = (altitude: number) => choisirVarietes(varietes('Pomme de terre'), { province: 'Nord-Kivu', altitude }, 20).rows.map((x) => x.nom)
        expect(noms(1600)).toEqual(expect.arrayContaining(['Cruza 148', 'Enfula', 'Kinja', "N'Simire"])); expect(noms(1600)).not.toContain('Gahinga'); expect(noms(1600)).not.toContain('Seszeni')
        expect(noms(2100)).toContain('Seszeni'); expect(noms(2100)).not.toContain('Montsama'); expect(noms(400)).toEqual([])
        const b = (c: string, nom: string) => bornesAltitude(varietes(c).find((v) => v.nom === nom)!.fiche)
        expect(b('Pomme de terre', 'Seszeni')).toEqual([2000, 9999]); expect(b('Haricot', 'Simama')).toEqual([1000, 1500]); expect(b('Manioc', 'Mayombe')).toEqual([0, 1730]); expect(b('Maïs', 'Inera 1')).toBeNull()
        expect(choisirVarietes(varietes('Haricot'), { province: 'Nord-Kivu', altitude: 1700 }, 99).rows.map((x) => x.nom)).not.toContain('Simama')
        expect(choisirVarietes(varietes('Riz'), { province: 'Nord-Kivu', altitude: 900 }, 99).rows.some((x) => /yangambi/i.test(x.nom))).toBe(false)
    })
    it('place inconnue : ne propose rien plutôt que de deviner', () => { expect(choisirVarietes(varietes('Haricot'), { province: null, altitude: null })).toEqual({ rows: [], total: 0 }) })
})
