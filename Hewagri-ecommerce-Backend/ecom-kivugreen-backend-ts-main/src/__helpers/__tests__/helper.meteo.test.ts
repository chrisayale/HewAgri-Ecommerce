import { alertesDe, chercherVilles, cleSon, conseilsDe, creneauxTraitement, debutDe, decalageDe, enRDC, et0Hargreaves, Heure, heuresDe, Jour, joursDe, lireSerie, risqueMildiou, variantesDe, villeDe, VILLES_RDC } from '../helper.meteo'

const T0 = Date.parse('2027-03-01T00:00:00Z')
const etape = (h: number, d: any = {}, p: any = { precipitation_amount: 0 }, six = false, code = 'cloudy') => ({
    time: new Date(T0 + h * 3600e3).toISOString(), data: { instant: { details: { air_temperature: 20, relative_humidity: 60, wind_speed: 2, cloud_area_fraction: 50, ...d } }, [six ? 'next_6_hours' : 'next_1_hours']: { summary: { symbol_code: code }, details: p } },
})
const brut = (l: any[]) => ({ properties: { timeseries: l } })
const heure = (i: number, x: Partial<Heure> = {}): Heure => ({ t: i, heure: i % 24, date: `2027-03-0${1 + Math.floor(i / 24)}`, temp: 20, hr: 60, vent: 5, pluie: 0, ciel: 'soleil', ...x })
const jour = (n: number, x: Partial<Jour> = {}): Jour => ({ date: `2027-03-0${n}`, max: 26, min: 16, pluie: 0, vent: 10, hr_jour: 60, ciel: 'soleil', complet: true, et0: 4, ...x })
const avis = (heures: Heure[], jours: Jour[], cle: string) => conseilsDe(heures, jours).find((c) => c.cle === cle)?.avis

describe('lieux', () => {
    it('trouve les villes sans accent ni majuscule, toutes en RDC', () => {
        expect(chercherVilles('BUK')[0][0]).toBe('Bukavu')
        expect(villeDe('mwene-ditu')![1]).toBe('Lomami')
        expect(VILLES_RDC.every(([, , a, o]) => enRDC(a, o))).toBe(true)
    })
    it('refuse une position hors du pays et neutralise les jokers', () => {
        expect(enRDC(48.8, 2.3)).toBe(false); expect(enRDC(NaN, 20)).toBe(false)
        expect(variantesDe('Kitchanga')).toBe('Ki%hanga%'); expect(variantesDe('Goma')).toBe('Goma%')
        expect(new Set(['Kitchanga', 'Kitshanga', 'Kichanga', 'Kishanga'].map(cleSon)).size).toBe(1); expect(cleSon('Kihanga')).not.toBe(cleSon('Kichanga'))
        expect(debutDe('100%_')).toBe('100\\%\\_%')
    })
    it('heure de l’ouest et de l’est', () => { expect(decalageDe('Kinshasa', 15)).toBe(1); expect(decalageDe('Kasaï', 20.8)).toBe(2); expect(decalageDe(null, 29)).toBe(2) })
})

describe('lecture de la prévision', () => {
    it('ignore les étapes incomplètes et convertit le vent en km/h', () => {
        const s = lireSerie(brut([etape(0), { time: 'x' }, { time: '2027-03-01T05:00:00Z', data: { instant: { details: { air_temperature: 20 } } } }]))
        expect(s).toHaveLength(1); expect(s[0].vent).toBeCloseTo(7.2)
        expect(lireSerie(null)).toEqual([]); expect(lireSerie({ properties: { timeseries: 'x' } })).toEqual([])
    })
    it('partage la pluie d’une étape de 6 heures entre les deux jours locaux', () => {
        const l = Array.from({ length: 8 }, (_, i) => etape(i * 6, {}, { precipitation_amount: i === 3 ? 12 : 0, air_temperature_max: 25, air_temperature_min: 15 }, true))
        const j = joursDe(lireSerie(brut(l)), -1.4, 2, T0)
        expect(j[0]).toMatchObject({ date: '2027-03-01', pluie: 8, max: 25, min: 15 }); expect(j[1].pluie).toBe(4)
    })
    it('garde l’heure en cours, à l’heure du lieu', () => {
        const h = heuresDe(lireSerie(brut([etape(0), etape(1), etape(2)])), 2, T0 + 90 * 60e3)
        expect(h.map((x) => x.heure)).toEqual([3, 4])
    })
    it('évapotranspiration plausible à l’équateur', () => { const v = et0Hargreaves(28, 16, -1.4, '2027-03-01'); expect(v).toBeGreaterThan(3.5); expect(v).toBeLessThan(6) })
})

describe('conseils', () => {
    const calme = Array.from({ length: 48 }, (_, i) => heure(i))
    it('traitement : de jour, sans vent, sans chaleur et jamais avant la pluie', () => {
        expect(creneauxTraitement(calme)[0]).toEqual({ date: '2027-03-01', de: 6, a: 18 })
        expect(creneauxTraitement(calme.map((h, i) => (i === 12 ? { ...h, pluie: 3 } : h)))[0]).toMatchObject({ de: 6, a: 9 })
        expect(creneauxTraitement(calme.map((h) => ({ ...h, vent: 20 })))).toEqual([])
        expect(creneauxTraitement(calme.map((h) => ({ ...h, temp: 33 })))).toEqual([])
        expect(creneauxTraitement(calme.slice(0, 9))).toEqual([])
    })
    it('mildiou : deux jours doux et saturés', () => {
        expect(risqueMildiou(calme)).toBe(false)
        expect(risqueMildiou(calme.map((h) => ({ ...h, hr: h.heure < 7 ? 95 : 70, temp: 16 })))).toBe(true)
        expect(risqueMildiou(calme.map((h) => ({ ...h, hr: 95, temp: 8 })))).toBe(false)
        expect(risqueMildiou(calme.slice(0, 40))).toBeNull()
    })
    it('semis, arrosage et séchage suivent la pluie prévue', () => {
        const sec = [1, 2, 3, 4, 5].map((n) => jour(n)), pluvieux = sec.map((j) => ({ ...j, pluie: 9, hr_jour: 85 }))
        expect([avis(calme, sec, 'semis'), avis(calme, sec, 'eau'), avis(calme, sec, 'sechage')]).toEqual(['prudence', 'defavorable', 'favorable'])
        expect([avis(calme, pluvieux, 'semis'), avis(calme, pluvieux, 'eau'), avis(calme, pluvieux, 'sechage')]).toEqual(['favorable', 'favorable', 'defavorable'])
        expect(avis(calme, [jour(1, { pluie: 60 }), ...sec.slice(1)], 'semis')).toBe('defavorable')
    })
    it('se tait quand les données manquent', () => expect(conseilsDe([], [jour(1)])).toEqual([]))
})

describe('alertes', () => {
    it('pluie, vent, froid ; rien par beau temps', () => {
        expect(alertesDe([jour(1)])).toEqual([])
        expect(alertesDe([jour(1, { pluie: 60, vent: 45, min: 4 })]).map((a) => [a.cle, a.niveau])).toEqual([['pluie', 'danger'], ['vent', 'attention'], ['froid', 'attention']])
        const deux = alertesDe([jour(1, { pluie: 55 }), jour(2, { pluie: 80 }), jour(3, { pluie: 32 })])
        expect(deux.map((a) => [a.titre, a.dates.length])).toEqual([["Très fortes pluies : jusqu'à 80 mm", 2], ['Fortes pluies : 32 mm', 1]])
        expect(alertesDe([1, 2, 3, 4, 5, 6, 7].map((n) => jour(n))).map((a) => a.cle)).toEqual(['secheresse'])
    })
})
