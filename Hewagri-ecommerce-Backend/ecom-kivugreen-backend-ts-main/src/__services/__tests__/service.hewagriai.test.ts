import http from 'http'
import { AddressInfo } from 'net'
import axios from 'axios'

/** Vrai petit serveur HTTP : le client de HewAgri AI doit voir les refus malgré l'intercepteur du service de paiement. */
let serveur: http.Server, statut = 200, appels = 0
beforeAll((fini) => {
    axios.interceptors.response.use((r) => r, (e) => (e.response ? e.response : Promise.reject(e))) // comme services.payements.ts
    serveur = http.createServer((q, r) => {
        q.resume(); appels++
        const s = statut; if (s === 503) statut = 200
        r.writeHead(s, { 'content-type': 'application/json' })
        r.end(JSON.stringify(s === 200 ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'brouillon', thought: true }, { text: 'Bonjour' }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2, thoughtsTokenCount: 3 } } : { error: { status: 'X' } }))
    }).listen(0, '127.0.0.1', () => {
        process.env.GEMINI_API_KEY = 'cle-de-test'
        process.env.GEMINI_API_URL = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/v1beta`
        fini()
    })
})
afterAll((fini) => { delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_URL; serveur.close(() => fini()) })
beforeEach(() => { statut = 200; appels = 0; jest.spyOn(console, 'log').mockImplementation(() => { }) })

import { ErreurIA, repondreQuestion } from '../service.hewagriai'

describe('service.hewagriai', () => {
    it('ignore la réflexion du modèle et compte ses jetons', async () => {
        expect(await repondreQuestion('x')).toMatchObject({ texte: 'Bonjour', entree: 5, sortie: 5 })
    })
    it('réessaie une panne passagère', async () => {
        statut = 503
        expect((await repondreQuestion('x')).texte).toBe('Bonjour')
        expect(appels).toBe(2)
    })
    it('un quota dépassé donne un message clair, sans nouvel essai', async () => {
        statut = 429
        await expect(repondreQuestion('x')).rejects.toThrow(/Trop d'analyses/)
        expect(appels).toBe(1)
    })
    it('une clé refusée ne dit rien de la clé', async () => {
        statut = 403
        const e = await repondreQuestion('x').catch((x) => x)
        expect(e).toBeInstanceOf(ErreurIA)
        expect(e.message).not.toMatch(/clé|cle-de-test/)
    })
})
