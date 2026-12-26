import { aLireHaut, nomDit, texteAudio } from '../helper.audiometeo'
import { aRattraper, attendReponse, intentionDe, menuDAccueil, meteoPendantPause } from '../helper.assistant'

const jour = (date: string, ciel: any, max = 22) => ({ date, max, min: 16, pluie: 3, vent: 10, hr_jour: 80, ciel, complet: true, et0: 4 })
const jours = [jour('2026-12-26', 'averses'), jour('2026-12-27', 'pluie', 23), jour('2026-12-28', 'averses'), jour('2026-12-29', 'averses'), jour('2026-12-30', 'couvert')]
const conseils: any[] = [
    { cle: 'traitement', titre: 'Traiter', avis: 'favorable', resume: 'x', creneaux: [{ date: '2026-12-27', de: 15, a: 18 }, { date: '2026-12-28', de: 6, a: 8 }] },
    { cle: 'semis', titre: 'Semer', avis: 'prudence', resume: 'Seulement 12 mm.' }, { cle: 'sechage', titre: 'Sécher', avis: 'defavorable', resume: 'x' }, { cle: 'maladies', titre: 'M', avis: 'favorable', resume: 'x' },
]
const bulletin = { date: '2026-12-26', jours, alertes: [], conseils } as any

describe('rattrapage après une pause sans réponse', () => {
    const t = new Date('2026-12-26T10:00:00Z'), il = (h: number) => new Date(t.getTime() - h * 3600000), ecrit = (min: number) => ({ attente: t.getTime() - min * 60000 }), contexte = ecrit(30)
    it("dix minutes sans réponse de l'équipe", () => {
        expect([9, 10, 11, 12 * 60, 25 * 60].map((min) => aRattraper({ pause_jusqua: il(-1), contexte: ecrit(min) }, t))).toEqual([false, true, true, true, false])
        expect([aRattraper({ pause_jusqua: null, contexte }, t), aRattraper({ pause_jusqua: il(-1), contexte: {} }, t), aRattraper({ muet: 1, pause_jusqua: il(-1), contexte }, t)]).toEqual(Array(3).fill(false))
    })
    it('conseiller demandé : toute la pause', () => {
        expect([-1, 0.1, 23, 25].map((h) => aRattraper({ attend_humain_depuis: il(12), pause_jusqua: il(h), contexte }, t))).toEqual([false, true, true, false])
    })
    it('à toute heure, tous les jours', () => {
        const a = Array.from({ length: 7 * 24 }, (_, h) => new Date(Date.UTC(2026, 11, 21, h)))
        expect(a.every((x) => aRattraper({ pause_jusqua: new Date(x.getTime() + 3600000), contexte: { attente: x.getTime() - 11 * 60000 } }, x))).toBe(true)
    })
    it('ok, merci et stop ne comptent pas', () => {
        expect(['ok', 'merci', 'stop', 'stop audio', 'ok merci', "D'accord, merci beaucoup", 'ok à demain', '👍'].map((x) => attendReponse('texte', x))).toEqual(Array(8).fill(false))
        expect(['Quel est le prix ?', 'bonjour', '2', 'conseiller', 'ok ?', 'merci, et le prix'].map((x) => attendReponse('texte', x))).toEqual(Array(6).fill(true))
        expect(attendReponse('photo')).toBe(true)
    })
})

describe('premier message', () => {
    it("n'importe quel mot ouvre le menu, un service précis est servi", () => {
        const menu = (t: string) => menuDAccueil('texte', intentionDe(t).type)
        expect(['azerty', 'ok', 'merci', '5', '?', '👍', 'maïs', 'suite', 'bonjour', 'je veux du riz'].map(menu)).toEqual(Array(10).fill(true))
        expect(['météo Goma', 'conseiller', 'stop', 'ma commande', 'inscrire une coopérative'].map(menu)).toEqual(Array(5).fill(false))
        expect([menuDAccueil('autre', 'autre'), menuDAccueil('photo', 'autre'), menuDAccueil('position', 'autre')]).toEqual([true, false, false])
    })
})

describe('pause : l’équipe parle, la météo répond quand même', () => {
    const dit = (texte: string, contexte: any = {}) => meteoPendantPause({ genre: 'texte', texte }, contexte, 1000)
    it('demande claire ou position', () => {
        expect(['météo Goma', 'Météo', 'Donnez-moi la météo de Masisi', 'hali ya hewa Goma', 'météo maïs Beni'].map((x) => dit(x))).toEqual([true, true, true, true, true])
        expect(meteoPendantPause({ genre: 'position' }, {})).toBe(true)
    })
    it("tout le reste va à l'équipe", () => {
        expect(['La météo est mauvaise', 'On vient demain si la météo le permet', '2', 'Goma', 'bonjour', 'suite', 'oui', 'je veux acheter du maïs', 'la météo était bonne hier'].map((x) => dit(x))).toEqual(Array(9).fill(false))
        expect(meteoPendantPause({ genre: 'photo' }, { etape: 'meteo', quand: 900 }, 1000)).toBe(false)
    })
    it('suite de cet échange, une demi-heure', () => {
        const lieu = { etape: 'meteo', quand: 900 }, culture = { etape: 'meteo_culture', quand: 900, culture: 'mais' }
        expect([dit('2', lieu), dit('Kibumba', lieu), dit('2', culture), dit('haricot', culture), dit('suite', culture)]).toEqual([true, true, true, true, true])
        expect([dit('merci', lieu), dit('je serai là à 15 h avec les sacs', lieu), dit('à demain', culture), dit('suite', { ...culture, culture: undefined })]).toEqual([false, false, false, false])
        expect(meteoPendantPause({ genre: 'texte', texte: '2' }, lieu, 900 + 31 * 60000)).toBe(false)
    })
})

describe('vocal météo', () => {
    it('noms de lieux écrits comme ils se disent', () => {
        expect(['Masisi', 'Bukavu', 'Rutshuru', 'Kitchanga', 'Kichanga', 'Kinshasa', 'Beni', 'Camp David', 'Muku II', 'Équateur'].map(nomDit)).toEqual(['Massissi', 'Boukavou', 'Routchourou', 'Kitchanga', 'Kitchanga', 'Kinchassa', 'Béni', 'Camp David', 'Moukou 2', 'Équateur'])
    })
    it('unités en toutes lettres', () => {
        expect(aLireHaut('Vent fort : 45 km/h, 12 mm, 25 °C, 2 000 m ⚠️ *NPK* 7 litres par m²')).toBe('Vent fort : 45 kilomètres par heure, 12 millimètres, 25 degrés, 2000 mètres NPK 7 litres par mètre carré')
    })
    it('météo seule : jours groupés, actions courtes', () => {
        const t = texteAudio({ lieu: { id: 'territoire-211', nom: 'Masisi' }, bulletin })
        expect(t).toContain('Bonjour. Voici la météo agricole de Massissi, pour ce samedi 26 décembre.')
        expect(t).toContain('Lundi et mardi, de petites pluies. Mercredi, un ciel nuageux.')
        expect(t).toContain('Vous pouvez traiter vos cultures demain de 15 heures à 18 heures et lundi de 6 heures à 8 heures.')
        expect(t).not.toMatch(/mildiou|undefined|averses|\d mm/)
        expect(t.trim()).toMatch(/Bon travail, avec Hiou Agri\.$/)
    })
    it("l'alerte passe avant la prévision, et le texte reste court", () => {
        const t = texteAudio({ lieu: { id: 'gps-1,2', nom: 'Votre position', detail: 'Près de Murara, Goma, Nord-Kivu' }, bulletin: { ...bulletin, alertes: [{ cle: 'pluie', niveau: 'danger', dates: ['2026-12-27'], titre: 'Très fortes pluies : 60 mm', conseil: 'Dégagez les rigoles.' }], messages: [{ titre: 'Avis', message: 'mot '.repeat(400) }] } })
        expect(t.length).toBeLessThan(1100)
        const u = texteAudio({ lieu: { id: 'gps-1,2', nom: 'Votre position', detail: 'Près de Murara, Goma, Nord-Kivu' }, bulletin: { ...bulletin, alertes: [{ cle: 'pluie', niveau: 'danger', dates: ['2026-12-27'], titre: 'Très fortes pluies : 60 mm', conseil: 'Dégagez les rigoles.' }] } })
        expect(u).toContain('votre position, près de Mourara'); expect(u).toContain('Attention. Très fortes pluies : 60 millimètres, demain. Dégagez les rigoles.')
        expect(u.indexOf('Attention')).toBeLessThan(u.indexOf("Aujourd'hui"))
    })
    it('culture : le verdict se dit, sans le mildiou des autres cultures', () => {
        const t = texteAudio({ lieu: { id: 'v', nom: 'Masisi' }, bulletin, culture: { avecMeteo: false, nom: 'Manioc', article: 'le manioc', semences: 2, guide: false, conseils: [{ cle: 'recolte', titre: 'Sécher le manioc', avis: 'defavorable', resume: 'De la pluie est prévue chaque jour.' }, { cle: 'maladies', titre: 'Surveiller', avis: 'prudence', resume: 'Temps favorable au mildiou de la pomme de terre et de la tomate.' }, { cle: 'eau', titre: 'Arroser', avis: 'prudence', resume: 'Il manquerait 7 litres.' }] } })
        expect(t).toBe("Voici les conseils pour le manioc, à Massissi.\nSécher le manioc. Déconseillé pour le moment. De la pluie est prévue chaque jour.\nArrosez les légumes et les jeunes plants, tôt le matin ou le soir.\nLes semences adaptées sont écrites sur l'image.\nBon travail, avec Hiou Agri.")
    })
    it('mots « audio » et « stop audio », sans changer « stop »', () => {
        expect(['stop audio', 'Sans audio', 'stop vocal', 'audio', 'Vocal', 'stop', 'météo Goma'].map((x) => intentionDe(x).type)).toEqual(['sans_audio', 'sans_audio', 'sans_audio', 'audio', 'audio', 'stop', 'meteo'])
    })
})
