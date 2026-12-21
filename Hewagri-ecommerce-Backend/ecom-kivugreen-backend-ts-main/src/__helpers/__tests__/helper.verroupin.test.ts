import {
    creerVerrouPin, MAX_ECHECS_PIN, DUREE_BLOCAGE_MS, messageEchecPin,
    genererCodeChiffres, pinTropSimple, masquerTelephone,
} from '../helper.verroupin'

describe('helper.verroupin - verrou par compte', () => {
    it(`bloque le compte au ${MAX_ECHECS_PIN}e échec et décompte les essais restants`, () => {
        let t = 1_000_000
        const v = creerVerrouPin(() => t)
        const restants: number[] = []
        for (let i = 0; i < MAX_ECHECS_PIN; i++) restants.push(v.echec('user:1'))
        expect(restants).toEqual([4, 3, 2, 1, 0])
        expect(v.minutesRestantes('user:1')).toBe(15)
    })

    it('ne bloque pas les autres comptes', () => {
        const v = creerVerrouPin(() => 0)
        for (let i = 0; i < MAX_ECHECS_PIN; i++) v.echec('user:1')
        expect(v.minutesRestantes('user:2')).toBe(0)
    })

    it('débloque après la durée de blocage', () => {
        let t = 0
        const v = creerVerrouPin(() => t)
        for (let i = 0; i < MAX_ECHECS_PIN; i++) v.echec('user:1')
        t = DUREE_BLOCAGE_MS - 1
        expect(v.minutesRestantes('user:1')).toBe(1)
        t = DUREE_BLOCAGE_MS
        expect(v.minutesRestantes('user:1')).toBe(0)
        expect(v.echec('user:1')).toBe(MAX_ECHECS_PIN - 1)
    })

    it('une connexion réussie remet le compteur à zéro', () => {
        const v = creerVerrouPin(() => 0)
        v.echec('user:1'); v.echec('user:1'); v.echec('user:1')
        v.reussite('user:1')
        expect(v.echec('user:1')).toBe(MAX_ECHECS_PIN - 1)
    })

    it('messages clairs selon les essais restants', () => {
        expect(messageEchecPin(1, 0)).toBe('Numéro ou code PIN incorrect. Il vous reste 1 essai.')
        expect(messageEchecPin(3, 0)).toContain('3 essais')
        expect(messageEchecPin(0, 15)).toContain('bloqué pendant 15 minutes')
    })
})

describe('helper.verroupin - codes et PIN', () => {
    it('génère des codes de la longueur demandée, zéros initiaux compris', () => {
        for (let i = 0; i < 200; i++) {
            expect(genererCodeChiffres(4)).toMatch(/^\d{4}$/)
            expect(genererCodeChiffres(6)).toMatch(/^\d{6}$/)
        }
    })

    it.each(['0000', '1111', '9999', '1234', '0123', '6789', '4321', '9876', '3210'])('refuse le PIN trop simple %s', pin => {
        expect(pinTropSimple(pin)).toBe(true)
    })

    it.each(['2580', '1357', '0429', '1122', '1235', '9087'])('accepte le PIN %s', pin => {
        expect(pinTropSimple(pin)).toBe(false)
    })

    it('masque le numéro en gardant l’indicatif et les 3 derniers chiffres', () => {
        expect(masquerTelephone('+243825391607')).toBe('+243 ••• ••• 607')
        expect(masquerTelephone('0825391607')).toBe('••• ••• 607')
        expect(masquerTelephone('')).toBe('•••')
    })
})
