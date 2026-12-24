import http from 'http'
import { AddressInfo } from 'net'
import axios from 'axios'

let ligne: any = null
jest.mock('../../__models/model.hewagriai', () => ({ ReglagesIA: { findOne: async () => ligne, upsert: async (x: any) => { ligne = { ...x, updatedAt: 1 } }, update: async (x: any) => { ligne = { ...ligne, ...x } } } }))

/** Vrai petit serveur HTTP : le client de HewAgri AI doit voir les refus malgré l'intercepteur du service de paiement. */
let serveur: http.Server, statut = 200, appels = 0, derniereCle: any
beforeAll((fini) => {
    axios.interceptors.response.use((r) => r, (e) => (e.response ? e.response : Promise.reject(e))) // comme services.payements.ts
    serveur = http.createServer((q, r) => {
        q.resume(); appels++; derniereCle = q.headers['x-goog-api-key']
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

import { ErreurIA, enregistrerCle, etatCle, repondreQuestion, retirerCle } from '../service.hewagriai'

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
    it('clé saisie dans l’administration : vérifiée, chiffrée, jamais rendue', async () => {
        process.env.APP_APAPPACCESKEY = process.env.APP_APAPPACCESKEY || 'maitre'
        const valeur = 'cle.saisie_dans-admin-WXYZ'
        statut = 403
        await expect(enregistrerCle(valeur, 1)).rejects.toThrow(/Google refuse/)
        await expect(enregistrerCle('courte', 1)).rejects.toThrow(/pas valide/)
        expect(ligne).toBeNull()
        statut = 200
        await enregistrerCle(valeur, 1)
        expect(JSON.stringify(ligne)).not.toContain(valeur)
        expect(await etatCle()).toMatchObject({ source: 'administration', fin: 'WXYZ', illisible: false })
        await repondreQuestion('x')
        expect(derniereCle).toBe(valeur)
        await retirerCle(1)
        expect((await etatCle()).source).toBe('serveur')
        await repondreQuestion('x')
        expect(derniereCle).toBe('cle-de-test')
    })
})
