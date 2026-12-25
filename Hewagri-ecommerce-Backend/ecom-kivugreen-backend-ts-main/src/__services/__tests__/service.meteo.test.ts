import http from 'http'
import { ErreurMeteo, previsionDe, viderCacheMeteo } from '../service.meteo'

let serveur: http.Server, demandes: http.IncomingMessage[] = [], statut = 200, temps = 1_800_000_000_000
const corps = JSON.stringify({ geometry: { coordinates: [29, -1, 1500] }, properties: { meta: { updated_at: '2027-01-15T00:00:00Z' }, timeseries: Array.from({ length: 30 }, (_, i) => ({ time: new Date(1_800_000_000_000 + i * 3600e3).toISOString(), data: { instant: { details: { air_temperature: 20 } }, next_1_hours: { details: { precipitation_amount: 0 } } } })) } })
beforeAll((fini) => {
    serveur = http.createServer((q, r) => { demandes.push(q); setTimeout(() => { r.writeHead(statut, { 'last-modified': 'Fri, 15 Jan 2027 08:00:00 GMT' }); r.end(statut === 200 ? corps : '') }, 20) }).listen(0, '127.0.0.1', () => { process.env.METEO_API_URL = `http://127.0.0.1:${(serveur.address() as any).port}/`; fini() })
})
afterAll((fini) => { delete process.env.METEO_API_URL; serveur.close(() => fini()) })
beforeEach(() => { viderCacheMeteo(); demandes = []; statut = 200; jest.spyOn(Date, 'now').mockImplementation(() => temps); jest.spyOn(console, 'log').mockImplementation(() => { }) })
afterEach(() => jest.restoreAllMocks())

describe('previsionDe', () => {
    it('une seule demande pour des voisins, avec une position arrondie et une identité', async () => {
        const [a, b] = await Promise.all([previsionDe(-1.40123, 28.81234), previsionDe(-1.3999, 28.8099)])
        expect(a.altitude).toBe(1500); expect(b.serie).toHaveLength(30)
        expect(demandes).toHaveLength(1); expect(demandes[0].url).toBe('/?lat=-1.4&lon=28.81'); expect(demandes[0].headers['user-agent']).not.toMatch(/axios/)
    })
    it('attend 3 heures puis demande seulement si la prévision a changé', async () => {
        await previsionDe(-1, 29); temps += 2 * 3600e3; await previsionDe(-1, 29); expect(demandes).toHaveLength(1)
        temps += 2 * 3600e3; statut = 304
        expect((await previsionDe(-1, 29)).serie).toHaveLength(30)
        expect(demandes).toHaveLength(2); expect(demandes[1].headers['if-modified-since']).toBe('Fri, 15 Jan 2027 08:00:00 GMT')
    })
    it('en panne : dernière prévision pendant 24 heures, puis un message clair', async () => {
        await previsionDe(-1, 29); statut = 500; temps += 4 * 3600e3
        expect((await previsionDe(-1, 29)).serie).toHaveLength(30)
        temps += 24 * 3600e3
        await expect(previsionDe(-1, 29)).rejects.toThrow(ErreurMeteo)
        await expect(previsionDe(-2, 29)).rejects.toThrow(/pas disponibles/)
    })
})
