import axios from 'axios';
import crypto from 'crypto';
import fs from 'fs';
import dotenv from 'dotenv';
import { log } from 'console';

dotenv.config();

/**
 * Client du service WhatsApp HewAgri (Hewagri-whatsapp-service, en Go, avec
 * whatsmeow) qui tourne sur le même serveur et n'écoute que sur 127.0.0.1.
 * Utilisé par Services.onSendSMS (serives.all.ts) pour les OTP et les
 * notifications, et par l'administration (connexion du numéro par QR code).
 *
 * La clé partagée est lue dans WA_SERVICE_CLE, ou à défaut dans le fichier
 * WA_SERVICE_CLE_FICHIER, créé au déploiement à côté de la session WhatsApp.
 * Aucune fonction ne lève d'exception : en cas de problème, un code d'erreur
 * est renvoyé et le SMS prend le relais (voir helper.canauxmessagerie.ts).
 */

const URL_SERVICE = (process.env.WA_SERVICE_URL || 'http://127.0.0.1:8095').replace(/\/+$/, '')
const FICHIER_CLE = process.env.WA_SERVICE_CLE_FICHIER || '/var/www/kivugreen/whatsapp/donnees/.cle'

let cleEnCache: { valeur: string, lueLe: number } | null = null

function cleService(): string {
    if (process.env.WA_SERVICE_CLE) return process.env.WA_SERVICE_CLE.trim()
    // Relue au plus toutes les 5 minutes : la clé peut être créée après le démarrage de l'API.
    if (cleEnCache && Date.now() - cleEnCache.lueLe < 5 * 60 * 1000) return cleEnCache.valeur
    let valeur = ''
    try { valeur = fs.readFileSync(FICHIER_CLE, 'utf8').trim() } catch { valeur = '' }
    cleEnCache = { valeur, lueLe: Date.now() }
    return valeur
}

/** Vérifie la clé présentée par le service WhatsApp quand c'est lui qui appelle l'API (assistant). */
export function cleServiceValide(presentee: unknown): boolean {
    const cle = cleService()
    if (cle.length < 32 || typeof presentee !== 'string') return false
    const empreinte = (v: string) => crypto.createHash('sha256').update(v).digest()
    return crypto.timingSafeEqual(empreinte(cle), empreinte(presentee))
}

export type StatutWhatsApp = {
    etat: 'demarrage' | 'deconnecte' | 'en_attente_qr' | 'connexion' | 'connecte' | 'indisponible',
    numero?: string,
    nom?: string,
    qr_image?: string,
    qr_expire_dans?: number,
    erreur?: string,
}

type Resultat<T = any> = { code: number, message: string, data?: T }

async function appeler<T>(methode: 'GET' | 'POST', chemin: string, corps?: any, delaiMs = 30000): Promise<Resultat<T>> {
    const cle = cleService()
    if (!cle) return { code: 503, message: "Service WhatsApp non installé sur ce serveur (clé introuvable)." }
    try {
        const { data, status } = await axios({
            method: methode,
            url: `${URL_SERVICE}${chemin}`,
            data: corps,
            timeout: delaiMs,
            headers: { 'X-Cle-Service': cle, 'Content-Type': 'application/json' },
            validateStatus: () => true,
        })
        if (status >= 200 && status < 300 && data?.ok) return { code: status, message: 'ok', data }
        return { code: status, message: data?.message || `Erreur du service WhatsApp (${status}).`, data }
    } catch (error: any) {
        log('Service WhatsApp injoignable :', error?.code || error?.message)
        return { code: 503, message: 'Service WhatsApp injoignable.' }
    }
}

const indisponible = (message: string): StatutWhatsApp => ({ etat: 'indisponible', erreur: message })

export const WhatsAppService = {
    statut: async (): Promise<StatutWhatsApp> => {
        const r = await appeler<{ statut: StatutWhatsApp }>('GET', '/statut', undefined, 8000)
        return r.data?.statut || indisponible(r.message)
    },

    connecter: async (): Promise<StatutWhatsApp> => {
        const r = await appeler<{ statut: StatutWhatsApp }>('POST', '/connecter', {}, 15000)
        return r.data?.statut || indisponible(r.message)
    },

    deconnecter: async (): Promise<StatutWhatsApp> => {
        const r = await appeler<{ statut: StatutWhatsApp }>('POST', '/deconnecter', {}, 25000)
        return r.data?.statut || indisponible(r.message)
    },

    /** Envoie un message texte ; code 200 = remis à WhatsApp. */
    envoyer: async ({ to, message }: { to: string, message: string }): Promise<Resultat> => {
        const r = await appeler('POST', '/envoyer', { telephone: to, message }, 30000)
        return r.code === 200 ? { code: 200, message: 'Message WhatsApp envoyé.', data: r.data } : r
    },
}
