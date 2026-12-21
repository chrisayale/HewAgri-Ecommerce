/**
 * Canaux d'envoi des messages de la plateforme : WhatsApp (par défaut), SMS,
 * ou les deux à la fois - réglés séparément pour les codes de vérification
 * (OTP, PIN, identifiants) et pour les notifications, depuis
 * l'administration (Paramètres > OTP et notifications, Configs.canal_otp /
 * Configs.canal_notifications).
 *
 * Règle de sécurité : un code ne doit jamais se perdre. Avec « WhatsApp »
 * seul, si l'envoi WhatsApp échoue (service non connecté, numéro sans
 * WhatsApp…), le SMS prend le relais automatiquement.
 */

export type Canal = 'whatsapp' | 'sms' | 'les_deux'
export type NatureMessage = 'otp' | 'notification'
export const CANAUX: Canal[] = ['whatsapp', 'sms', 'les_deux']
export const CANAL_PAR_DEFAUT: Canal = 'whatsapp'

export const LIBELLES_CANAUX: Record<Canal, string> = {
    whatsapp: 'WhatsApp (SMS en secours)',
    sms: 'SMS uniquement',
    les_deux: 'WhatsApp et SMS',
}

export const estCanal = (v: unknown): v is Canal => typeof v === 'string' && (CANAUX as string[]).includes(v)

export const normaliserCanal = (v: unknown): Canal => (estCanal(v) ? v : CANAL_PAR_DEFAUT)

/**
 * Reconnaît un message porteur d'un secret (code de vérification, PIN,
 * mot de passe, identifiants, code de livraison) : il suit alors le
 * réglage « OTP ». Tout le reste est une notification.
 */
const MOTIFS_OTP = /code\s+de\s+v[ée]ri?r?ification|code\s+pin|\bpin\b|mot\s+de\s+passe|identifiant|confirmation\s+de\s+livraison|votre\s+code|est\s+votre\s+code/i

export function natureDuMessage(contenu: string, explicite?: NatureMessage): NatureMessage {
    if (explicite === 'otp' || explicite === 'notification') return explicite
    return MOTIFS_OTP.test(contenu || '') ? 'otp' : 'notification'
}

export type ResultatEnvoi = { code: number, message: string, data?: any }
export type Tentative = { canal: 'whatsapp' | 'sms', succes: boolean, resultat: ResultatEnvoi, secours: boolean }

const reussi = (r: ResultatEnvoi) => r.code === 200 || r.code === 201

/**
 * Envoie selon le canal choisi et renvoie chaque tentative (pour le journal).
 * Les fonctions d'envoi ne doivent jamais lever d'exception : elles
 * renvoient un ResultatEnvoi (code 200/201 = succès).
 */
export async function envoyerSelonCanal({ canal, envoyerWhatsApp, envoyerSms }: {
    canal: Canal,
    envoyerWhatsApp: () => Promise<ResultatEnvoi>,
    envoyerSms: () => Promise<ResultatEnvoi>,
}): Promise<{ succes: boolean, tentatives: Tentative[] }> {
    const tentatives: Tentative[] = []
    const essayer = async (c: 'whatsapp' | 'sms', secours: boolean) => {
        let resultat: ResultatEnvoi
        try {
            resultat = await (c === 'whatsapp' ? envoyerWhatsApp() : envoyerSms())
        } catch (e: any) {
            resultat = { code: 500, message: e?.message || String(e) }
        }
        const t = { canal: c, succes: reussi(resultat), resultat, secours }
        tentatives.push(t)
        return t
    }

    if (canal === 'sms') {
        await essayer('sms', false)
    } else if (canal === 'les_deux') {
        await Promise.all([essayer('whatsapp', false), essayer('sms', false)])
    } else {
        const wa = await essayer('whatsapp', false)
        if (!wa.succes) await essayer('sms', true)
    }
    return { succes: tentatives.some(t => t.succes), tentatives }
}
