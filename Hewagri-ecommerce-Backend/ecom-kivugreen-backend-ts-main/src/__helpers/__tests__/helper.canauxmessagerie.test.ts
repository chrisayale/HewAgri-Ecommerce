import { envoyerSelonCanal, natureDuMessage, normaliserCanal, estCanal } from '../helper.canauxmessagerie'

const ok = () => Promise.resolve({ code: 200, message: 'ok' })
const ko = () => Promise.resolve({ code: 503, message: 'ko' })

describe('helper.canauxmessagerie - nature du message', () => {
    it.each([
        'Bonjour Jean votre compte a été crée avec succès. Ceci est votre code de vérification 123456',
        'Ceci est votre code de vérirification 123456',
        '482913 est votre code HewAgri pour créer votre code PIN.',
        'Identifiant : +243810000000, code PIN : 2580.',
        'Votre mot de passe a été mise à jour avec succès !',
        'KG-4821 \nBonjour ceci est votre de confirmation de livraison',
    ])('reconnaît un code : %s', contenu => expect(natureDuMessage(contenu)).toBe('otp'))

    it.each([
        'Bonjour Jean nous avons reçu votre commande de Maïs',
        'Votre livraison arrive demain à Goma.',
        "Votre demande de crédit a été validée.",
    ])('reconnaît une notification : %s', contenu => expect(natureDuMessage(contenu)).toBe('notification'))

    it('la nature explicite l\'emporte', () => {
        expect(natureDuMessage('Bonjour', 'otp')).toBe('otp')
        expect(natureDuMessage('Votre code PIN 1234', 'notification')).toBe('notification')
    })
})

describe('helper.canauxmessagerie - canal', () => {
    it('WhatsApp par défaut pour toute valeur inconnue', () => {
        expect(normaliserCanal(undefined)).toBe('whatsapp')
        expect(normaliserCanal('telegram')).toBe('whatsapp')
        expect(normaliserCanal('sms')).toBe('sms')
        expect(estCanal('les_deux')).toBe(true)
        expect(estCanal('LES_DEUX')).toBe(false)
    })
})

describe('helper.canauxmessagerie - envoyerSelonCanal', () => {
    it('sms : un seul envoi, par SMS', async () => {
        const wa = jest.fn(ok), sms = jest.fn(ok)
        const r = await envoyerSelonCanal({ canal: 'sms', envoyerWhatsApp: wa, envoyerSms: sms })
        expect(r.succes).toBe(true)
        expect(wa).not.toHaveBeenCalled()
        expect(r.tentatives.map(t => t.canal)).toEqual(['sms'])
    })

    it('whatsapp réussi : pas de SMS', async () => {
        const sms = jest.fn(ok)
        const r = await envoyerSelonCanal({ canal: 'whatsapp', envoyerWhatsApp: ok, envoyerSms: sms })
        expect(sms).not.toHaveBeenCalled()
        expect(r.tentatives).toEqual([expect.objectContaining({ canal: 'whatsapp', succes: true, secours: false })])
    })

    it('whatsapp en échec : SMS de secours', async () => {
        const r = await envoyerSelonCanal({ canal: 'whatsapp', envoyerWhatsApp: ko, envoyerSms: ok })
        expect(r.succes).toBe(true)
        expect(r.tentatives.map(t => [t.canal, t.succes, t.secours])).toEqual([['whatsapp', false, false], ['sms', true, true]])
    })

    it('une exception d\'envoi est traitée comme un échec, jamais propagée', async () => {
        const r = await envoyerSelonCanal({ canal: 'whatsapp', envoyerWhatsApp: () => Promise.reject(new Error('panne')), envoyerSms: ok })
        expect(r.succes).toBe(true)
        expect(r.tentatives[0].resultat.message).toBe('panne')
    })

    it('les deux : deux envois ; échec seulement si les deux échouent', async () => {
        const wa = jest.fn(ok), sms = jest.fn(ok)
        expect((await envoyerSelonCanal({ canal: 'les_deux', envoyerWhatsApp: wa, envoyerSms: sms })).succes).toBe(true)
        expect(wa).toHaveBeenCalledTimes(1)
        expect(sms).toHaveBeenCalledTimes(1)
        expect((await envoyerSelonCanal({ canal: 'les_deux', envoyerWhatsApp: ko, envoyerSms: ok })).succes).toBe(true)
        expect((await envoyerSelonCanal({ canal: 'les_deux', envoyerWhatsApp: ko, envoyerSms: ko })).succes).toBe(false)
    })
})
