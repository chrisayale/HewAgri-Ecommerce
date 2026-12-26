import { alertesDe, conseilsDe, creneauxTraitement, Jour, SEUILS_DEFAUT } from '../helper.meteo'
import { lireSeuils, messagesPour, messageVue, statutMessage, validerMessage, validerSeuils } from '../helper.reglagesmeteo'
import { texteMeteo } from '../helper.assistant'

const T = Date.parse('2027-03-10T12:00:00Z'), H = 3600e3
const jour = (n: number, x: Partial<Jour> = {}): Jour => ({ date: `2027-03-0${n}`, max: 26, min: 16, pluie: 10, vent: 10, hr_jour: 60, ciel: 'soleil', complet: true, et0: 4, ...x })
const m = (x: any = {}) => messageVue({ id: 1, titre: 'Crue', message: 'Quittez la rive.', niveau: 'info', provinces: '[]', debut: new Date(T - H), fin: new Date(T + H), arrete: 0, ...x })

describe('seuils', () => {
    it('reprend les valeurs d’origine quand rien n’est réglé ou que la base est abîmée', () => {
        for (const x of [null, undefined, '{', 'null', { vent: 'x' }, { vent: 900 }, { pluie_attention: 60 }]) expect(lireSeuils(x)).toEqual(SEUILS_DEFAUT)
        expect(lireSeuils('{"vent":30}')).toEqual({ ...SEUILS_DEFAUT, vent: 30 })
    })
    it('refuse les valeurs vides, hors bornes ou inversées', () => {
        expect(validerSeuils({ ...SEUILS_DEFAUT, froid: null })).toHaveProperty('erreur'); expect(validerSeuils({ ...SEUILS_DEFAUT, froid: '' })).toHaveProperty('erreur')
        expect(validerSeuils({ ...SEUILS_DEFAUT, vent: 5 })).toHaveProperty('erreur'); expect(validerSeuils({ ...SEUILS_DEFAUT, pluie_danger: 30 })).toHaveProperty('erreur')
        expect(validerSeuils(SEUILS_DEFAUT)).toEqual({ seuils: SEUILS_DEFAUT })
    })
    it('change les alertes et les créneaux de traitement', () => {
        const j = [jour(1, { pluie: 22, vent: 32 })]
        expect(alertesDe(j)).toEqual([])
        expect(alertesDe(j, { ...SEUILS_DEFAUT, pluie_attention: 20, vent: 30 })).toHaveLength(2)
        const h = Array.from({ length: 48 }, (_, i) => ({ t: i, heure: i % 24, date: `2027-03-0${1 + Math.floor(i / 24)}`, temp: 20, hr: 60, vent: 18, pluie: 0, ciel: 'soleil' as const })), s = { ...SEUILS_DEFAUT, traitement_vent: 20 }
        expect(creneauxTraitement(h)).toEqual([]); expect(creneauxTraitement(h, s).length).toBeGreaterThan(0)
        expect(conseilsDe(h, j, s).find((c) => c.cle === 'traitement')!.avis).not.toBe(conseilsDe(h, j).find((c) => c.cle === 'traitement')!.avis)
    })
})

describe('messages', () => {
    const bon = { titre: 'Crue du lac', message: 'Quittez la rive.', niveau: 'danger', provinces: ['Nord-Kivu'], debut: new Date(T).toISOString(), fin: new Date(T + H).toISOString() }
    it('contrôle la saisie', () => {
        expect(validerMessage(bon, ['Nord-Kivu'])).toHaveProperty('champs')
        for (const x of [{ titre: 'a' }, { message: '' }, { niveau: 'x' }, { provinces: ['Paris'] }, { provinces: 'Nord-Kivu' }, { fin: 'x' }, { fin: bon.debut }, { fin: new Date(T + 91 * 24 * H).toISOString() }]) expect(validerMessage({ ...bon, ...x }, ['Nord-Kivu'])).toHaveProperty('erreur')
    })
    it('suit la période, la province et la gravité', () => {
        expect(['en_ligne', 'arrete', 'termine', 'programme']).toEqual([m(), m({ arrete: 1 }), m({ fin: new Date(T) }), m({ debut: new Date(T + 1) })].map((x) => statutMessage(x, T)))
        const l = [m(), m({ id: 2, niveau: 'danger', provinces: '["Nord-Kivu"]' }), m({ id: 3, arrete: 1 })]
        expect(messagesPour(l, 'nord kivu', T).map((x) => x.id)).toEqual([2, 1])
        expect(messagesPour(l, 'Kinshasa', T).map((x) => x.id)).toEqual([1]); expect(messagesPour(l, null, T).map((x) => x.id)).toEqual([1])
    })
    it('apparaît dans la réponse WhatsApp', () => {
        const base = { lieu: { id: 'ville-goma', nom: 'Goma', detail: '' }, altitude: null, heures: [], jours: [jour(1)], alertes: [], conseils: [] }
        expect(texteMeteo({ ...base, messages: [m()] })).toContain('📢 *Crue*\nQuittez la rive.'); expect(texteMeteo(base)).not.toContain('📢')
    })
})
