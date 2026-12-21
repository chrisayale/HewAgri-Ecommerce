/**
 * Verrou anti-devinette des codes PIN (4 chiffres = 10 000 possibilités).
 *
 * Le limiteur par IP (middleware.ratelimit.ts) ne suffit pas : un attaquant
 * qui change d'adresse peut essayer les 10 000 PIN d'un même compte. Ici on
 * compte les échecs PAR COMPTE : après MAX_ECHECS_PIN essais ratés, le compte
 * est bloqué DUREE_BLOCAGE_MS, quelle que soit l'adresse de l'attaquant.
 *
 * Les compteurs vivent en mémoire : l'API tourne en un seul processus (pm2
 * fork_mode, 1 instance). Un redémarrage les remet à zéro, ce qui reste
 * acceptable (au pire 5 essais de plus par redémarrage).
 */

import { randomInt } from 'crypto'

export const MAX_ECHECS_PIN = 5
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000

type Etat = { echecs: number, bloqueJusqua: number }

export function creerVerrouPin(maintenant: () => number = Date.now) {
    const etats = new Map<string, Etat>()

    /** Minutes restantes de blocage (0 si le compte n'est pas bloqué). */
    const minutesRestantes = (cle: string): number => {
        const e = etats.get(cle)
        if (!e || !e.bloqueJusqua) return 0
        const reste = e.bloqueJusqua - maintenant()
        if (reste <= 0) {
            etats.delete(cle)
            return 0
        }
        return Math.ceil(reste / 60000)
    }

    /** Enregistre un échec ; renvoie le nombre d'essais restants (0 = bloqué). */
    const echec = (cle: string): number => {
        const e = etats.get(cle) || { echecs: 0, bloqueJusqua: 0 }
        e.echecs += 1
        if (e.echecs >= MAX_ECHECS_PIN) {
            e.echecs = 0
            e.bloqueJusqua = maintenant() + DUREE_BLOCAGE_MS
            etats.set(cle, e)
            return 0
        }
        etats.set(cle, e)
        return MAX_ECHECS_PIN - e.echecs
    }

    const reussite = (cle: string): void => { etats.delete(cle) }

    return { minutesRestantes, echec, reussite }
}

/** Instance partagée par l'API (connexion par PIN et création du PIN par SMS). */
export const verrouPin = creerVerrouPin()

export function messageBlocage(minutes: number): string {
    return `Trop d'essais incorrects. Pour votre sécurité, ce compte est bloqué pendant ${minutes} minute${minutes > 1 ? 's' : ''}.`
}

export function messageEchecPin(restants: number, minutesBlocage: number): string {
    if (restants <= 0) return messageBlocage(minutesBlocage)
    return `Numéro ou code PIN incorrect. Il vous reste ${restants} essai${restants > 1 ? 's' : ''}.`
}

/** Code numérique aléatoire (PIN, code SMS) tiré d'une source cryptographique. */
export function genererCodeChiffres(longueur: number): string {
    let code = ''
    for (let i = 0; i < longueur; i++) code += String(randomInt(0, 10))
    return code
}

/**
 * PIN trop facile à deviner, refusé à la création : quatre chiffres
 * identiques (0000, 1111…) ou une suite (1234, 4321, 0123…).
 */
export function pinTropSimple(pin: string): boolean {
    if (!/^\d{4}$/.test(pin)) return false
    if (/^(\d)\1{3}$/.test(pin)) return true
    const d = pin.split('').map(Number)
    const pas = d[1] - d[0]
    return (pas === 1 || pas === -1) && d.every((c, i) => i === 0 || c - d[i - 1] === pas)
}

export const MESSAGE_PIN_TROP_SIMPLE = "Ce code PIN est trop facile à deviner (chiffres identiques ou qui se suivent). Choisissez-en un autre."

/** +243825391607 -> « +243 ••• ••• 607 », pour confirmer l'envoi d'un SMS sans dévoiler le numéro. */
export function masquerTelephone(phone: string): string {
    const chiffres = String(phone || '').replace(/[^\d]/g, '')
    if (chiffres.length < 6) return '•••'
    const fin = chiffres.slice(-3)
    const indicatif = chiffres.length > 10 ? `+${chiffres.slice(0, chiffres.length - 9)} ` : ''
    return `${indicatif}••• ••• ${fin}`
}
