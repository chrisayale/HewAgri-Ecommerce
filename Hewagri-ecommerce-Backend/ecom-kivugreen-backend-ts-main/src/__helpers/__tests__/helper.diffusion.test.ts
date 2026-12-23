import { normaliserTelephone, personnaliser, preparerDestinataires, segmentsSms, validerDiffusion, DESTINATAIRES_MAX } from '../helper.diffusion'

describe('normaliserTelephone', () => {
    it.each([
        ['0812345678', '0812345678'],
        ['+243 812 345 678', '0812345678'],
        ['243812345678', '0812345678'],
        ['00243-81-234-5678', '0812345678'],
        ['812345678', '0812345678'],
    ])('%s -> %s', (brut, attendu) => expect(normaliserTelephone(brut)).toBe(attendu))

    it.each([null, '', 'abc', '08123', '+33612345678', '0012345678'])('rejette %p', (brut) => expect(normaliserTelephone(brut)).toBeNull())
})

describe('preparerDestinataires', () => {
    it('retire invalides et doublons (le premier gagne)', () => {
        const r = preparerDestinataires([
            { nom: 'Coop A', phone: '0812345678', categorie: 'cooperatives' },
            { nom: 'Doublon', phone: '+243812345678' },
            { nom: 'Sans numéro', phone: null },
            { nom: 'Agri B', phone: '0991112223' },
        ])
        expect(r.valides).toEqual([
            { nom: 'Coop A', phone: '0812345678', categorie: 'cooperatives' },
            { nom: 'Agri B', phone: '0991112223' },
        ])
        expect(r.invalides).toBe(1)
        expect(r.doublons).toBe(1)
    })
    it('accepte une entrée qui n\'est pas un tableau', () => {
        expect(preparerDestinataires(undefined)).toEqual({ valides: [], invalides: 0, doublons: 0 })
    })
})

describe('personnaliser', () => {
    it('remplace {nom}', () => expect(personnaliser('Bonjour {nom}, la collecte est demain.', { phone: '0', nom: 'Marie' })).toBe('Bonjour Marie, la collecte est demain.'))
    it('retire {nom} proprement sans nom', () => expect(personnaliser('Bonjour {nom}, la collecte est demain.', { phone: '0' })).toBe('Bonjour, la collecte est demain.'))
    it('laisse un message sans {nom} intact', () => expect(personnaliser('Réunion à 10 h.', { phone: '0', nom: 'X' })).toBe('Réunion à 10 h.'))
})

describe('validerDiffusion', () => {
    const un = [{ phone: '0812345678' }]
    it('accepte un envoi correct', () => expect(validerDiffusion({ message: 'Bonjour', canal: 'whatsapp', destinataires: un })).toBeNull())
    it('refuse un message vide', () => expect(validerDiffusion({ message: '  ', canal: 'sms', destinataires: un })).toMatch(/vide/))
    it('refuse un canal inconnu', () => expect(validerDiffusion({ message: 'x', canal: 'email', destinataires: un })).toMatch(/WhatsApp/))
    it('refuse sans destinataire', () => expect(validerDiffusion({ message: 'x', canal: 'sms', destinataires: [] })).toMatch(/destinataire/))
    it('refuse au-delà du maximum', () => expect(validerDiffusion({ message: 'x', canal: 'sms', destinataires: Array(DESTINATAIRES_MAX + 1).fill(un[0]) })).toMatch(/Au plus/))
})

describe('segmentsSms', () => {
    it('compte les segments', () => {
        expect(segmentsSms('')).toBe(0)
        expect(segmentsSms('a'.repeat(160))).toBe(1)
        expect(segmentsSms('a'.repeat(161))).toBe(2)
        expect(segmentsSms('é'.repeat(100))).toBe(1)
        expect(segmentsSms('ê'.repeat(71))).toBe(2)
    })
})
