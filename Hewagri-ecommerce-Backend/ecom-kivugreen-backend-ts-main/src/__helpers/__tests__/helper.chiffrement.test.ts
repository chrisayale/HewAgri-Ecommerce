import { chiffrer, dechiffrer } from '../helper.chiffrement'

const avant = process.env.APP_APAPPACCESKEY
beforeEach(() => { process.env.APP_APAPPACCESKEY = 'secret-de-test' })
afterAll(() => { process.env.APP_APAPPACCESKEY = avant })

describe('chiffrement', () => {
    it('aller-retour, sans texte en clair, différent à chaque fois', () => {
        const a = chiffrer('ma-cle'), b = chiffrer('ma-cle')
        expect(a).not.toContain('ma-cle')
        expect(a).not.toBe(b)
        expect(dechiffrer(a)).toBe('ma-cle')
    })
    it('texte modifié, autre clé du serveur, vide : null', () => {
        const a = chiffrer('ma-cle'), p = a.split(':')
        p[4] = Buffer.from('autre!').toString('base64')
        expect(dechiffrer(p.join(':'))).toBeNull()
        expect(dechiffrer(null)).toBeNull()
        process.env.APP_APAPPACCESKEY = 'change'
        expect(dechiffrer(a)).toBeNull()
    })
})
