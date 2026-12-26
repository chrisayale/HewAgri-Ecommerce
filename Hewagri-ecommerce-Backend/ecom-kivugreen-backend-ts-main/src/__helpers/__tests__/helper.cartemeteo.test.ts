import sharp from 'sharp'
import { rendreCarte, photoCarte } from '../../__services/service.cartemeteo'
import { carteCulture, carteGuide, carteMeteo, lignes, mesure } from '../helper.cartemeteo'
import { conseilsCulture, CULTURES, cultureDe, periodeSemis, saisonDe } from '../helper.meteoculture'
import { conseilsDe, Heure, Jour } from '../helper.meteo'

const jours: Jour[] = [1, 2, 3, 4, 5].map((n) => ({ date: `2027-03-0${n}`, max: 24, min: 14, pluie: n === 2 ? 45.5 : 0, vent: 10, hr_jour: 60, ciel: n === 2 ? 'orage' : 'soleil', complet: true, et0: 4 }))
const heures: Heure[] = Array.from({ length: 48 }, (_, i) => ({ t: i, heure: (i + 9) % 24, date: `2027-03-0${1 + Math.floor((i + 9) / 24)}`, temp: 18, hr: 95, vent: 5, pluie: 0, ciel: 'couvert' }))
const b = { date: '2027-03-01', altitude: 2034.4, heures, jours, conseils: conseilsDe(heures, jours), alertes: [{ cle: 'pluie', niveau: 'attention', dates: ['2027-03-02'], titre: 'Fortes pluies', conseil: 'Ouvrez les rigoles.' }] as any, messages: [{ titre: 'Avis <officiel> & urgent', message: 'Message 🌧️ de test' }] }
const lieu = { nom: 'Mbanza-Ngungu Kasangulu Centre-Ville du Territoire', detail: 'Village, Masisi, Nord-Kivu' }, saison = saisonDe(b.date, 'Nord-Kivu')
const fiche = (cle: string, vide = false): any => {
    const c = cultureDe(cle)!
    return { culture: { cle, nom: c.nom, article: c.article, validee: Boolean(c.fiche) }, saison, periode: c.fiche && periodeSemis(c.fiche, b.date), conseils: conseilsCulture(c, { base: vide ? [] : b.conseils, heures: vide ? [] : heures, jours: vide ? [] : jours, date: b.date, altitude: 2034, province: 'Nord-Kivu', pluie_forte: 30 }), guide: c.fiche?.guide || [], source: null, semences: { conseil: null, au_catalogue: 0, total: 0, rows: [] } }
}
const v: any = { nom: 'Apska / Tokachini Très Long Nom De Variété', slug: 'x', en_vente: true, cycle: 'moins de 100 jours', a_partir_de: { prix: 5000, devise: 'CDF' }, raisons: [], rendement: '3.703 kg/ha', photo: null }

describe('cartes météo en image', () => {
    it('coupe le texte sans dépasser, ni séparer un nombre de son unité', () => {
        const l = lignes('Le maïs préfère environ 25 °C en moyenne : à 1700 m, choisissez une variété précoce', 30, 500, 330)
        expect(l.every((x) => mesure(x, 30, 500) <= 330)).toBe(true); expect(l.some((x) => /^(°C|:|m\b)/.test(x))).toBe(false)
        expect(lignes('un deux trois quatre cinq six', 30, 500, 150, 2)[1]).toMatch(/…$/)
    })
    it('météo, puis chaque culture et chaque guide : dessin valide, hauteur raisonnable', () => {
        const cartes = [carteMeteo({ lieu, b, saison }), carteMeteo({ lieu, b: { ...b, heures: [], jours: [], conseils: [], alertes: [] }, saison, seul: true })]
        for (const c of CULTURES) {
            cartes.push(carteCulture({ c: fiche(c.cle), culture: c, lieu, b, varietes: [v, v, v] }), carteCulture({ c: fiche(c.cle, true), culture: c, lieu, b: { ...b, heures: [], jours: [] }, varietes: [] }))
            if (c.fiche) cartes.push(carteGuide({ c: fiche(c.cle), date: b.date }))
        }
        for (const x of cartes) { expect(x.svg).not.toMatch(/NaN|undefined|Infinity/); expect(x.h).toBeGreaterThan(700); expect(x.h).toBeLessThan(4600) }
    })
    it('la période de semis à cheval sur fin août et septembre est dessinée en deux morceaux', () => {
        const barres = (cle: string) => (carteCulture({ c: fiche(cle), culture: cultureDe(cle)!, lieu, b, varietes: [] }).svg.match(/height="18" rx="9"/g) || []).length - 1
        expect(barres('pomme-de-terre')).toBe(3); expect(barres('mais')).toBe(2); expect(barres('tomate')).toBe(-1)
    })
    it('JPEG de 1080 pixels avec sa miniature ; photo absente ou distante ignorée', async () => {
        const r = await rendreCarte(carteMeteo({ lieu, b, saison })), m = await sharp(Buffer.from(r.image, 'base64')).metadata()
        expect(m).toMatchObject({ format: 'jpeg', width: 1080, height: r.hauteur }); expect(r.image.length).toBeLessThan(900000); expect(r.miniature.length).toBeLessThan(20000)
        expect(await photoCarte('__assets/as_assets/absente.jpg')).toBeNull(); expect(await photoCarte('https://exemple.invalid/x.jpg')).toBeNull()
    })
})
