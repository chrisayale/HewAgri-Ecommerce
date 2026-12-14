import dotenv from 'dotenv';
import axios from 'axios';
import { log } from 'console';
import { completeCodeCountryToPhoneNumber } from '../__helpers/helper.fillphone';

dotenv.config();

// Toutes les clés/tokens/URLs viennent de l'environnement (jamais en dur) -
// seules les URLs documentées de Keccel servent de valeur par défaut, pas
// les secrets (KECCEL_API_KEY / KECCEL_SMS_TOKEN), qui restent vides tant
// que l'environnement ne les fournit pas (voir sendOtp/verifyOtp/sendSms,
// qui renvoient une erreur propre plutôt que de planter au chargement du
// module - un .env incomplet ne doit pas casser tout le reste de l'app).
const {
    KECCEL_API_KEY,
    KECCEL_OTP_CHANNEL,
    KECCEL_OTP_URL = 'https://ksm.keccel.com/api/v2/otp',
    KECCEL_SMS_TOKEN,
    KECCEL_SMS_FROM,
    KECCEL_SMS_URL = 'https://api.keccel.com/sms/v2/message.asp',
    KECCEL_SMS_DELIVERY_URL = 'https://api.keccel.com/sms/delivery.asp',
    KECCEL_SMS_BALANCE_URL = 'https://api.keccel.com/sms/balance.asp',
} = process.env;

export interface KeccelResult {
    code: number
    message: string
    data?: any
}

// Keccel attend un format RDC international sans "+" ni espaces
// (243XXXXXXXXX) - complete_code_country le produit déjà avec withoutplus.
export const normalizeMobileRDC = ({ phone }: { phone: string }): string =>
    completeCodeCountryToPhoneNumber({ phone, withoutplus: true });

export const KeccelService = {
    // POST https://ksm.keccel.com/api/v2/otp - { mobile, channel }
    sendOtp: async ({ mobile, channel }: { mobile: string, channel?: number }): Promise<KeccelResult & { reference?: string }> => {
        if (!KECCEL_API_KEY) return { code: 500, message: "KECCEL_API_KEY n'est pas configurée dans l'environnement." };
        try {
            const { data } = await axios({
                method: 'POST',
                url: KECCEL_OTP_URL,
                data: {
                    mobile: normalizeMobileRDC({ phone: mobile }),
                    channel: channel ?? parseInt(KECCEL_OTP_CHANNEL || '1', 10),
                },
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KECCEL_API_KEY}` },
            });
            if (data?.status === 'success' && data?.reference) {
                return { code: 200, message: 'OTP envoyé avec succès.', reference: data.reference, data };
            }
            return { code: 400, message: data?.message || "Échec de l'envoi de l'OTP.", data };
        } catch (error: any) {
            log(error?.toString());
            return { code: error?.response?.status || 500, message: "Erreur réseau/API lors de l'envoi de l'OTP.", data: error?.response?.data || error?.toString() };
        }
    },

    // GET https://ksm.keccel.com/api/v2/otp/verify?reference=&otp=
    verifyOtp: async ({ reference, otp }: { reference: string, otp: string | number }): Promise<KeccelResult & { matched: boolean }> => {
        if (!KECCEL_API_KEY) return { code: 500, matched: false, message: "KECCEL_API_KEY n'est pas configurée dans l'environnement." };
        if (!reference || (otp === undefined || otp === null || otp === '')) {
            return { code: 406, matched: false, message: 'reference et otp sont requis.' };
        }
        try {
            const { data } = await axios({
                method: 'GET',
                url: `${KECCEL_OTP_URL}/verify`,
                params: { reference, otp },
                headers: { Authorization: `Bearer ${KECCEL_API_KEY}` },
            });
            if (data?.status === 'success' && data?.matched === 'yes') {
                return { code: 200, matched: true, message: 'Code OTP vérifié.', data };
            }
            return { code: 401, matched: false, message: data?.message || 'Code invalide, expiré ou déjà utilisé.', data };
        } catch (error: any) {
            log(error?.toString());
            return { code: error?.response?.status || 500, matched: false, message: 'Erreur réseau/API lors de la vérification du code OTP.', data: error?.response?.data || error?.toString() };
        }
    },

    // POST https://api.keccel.com/sms/v2/message.asp - { token, to, message, from }
    // Utilisé par Services.onSendSMS (serives.all.ts) pour tous les SMS
    // transactionnels existants (PIN, identifiants @kivugreen.cd, proches,
    // confirmations partenaires/banques) - jamais d'exception remontée ici,
    // un incident SMS ne doit pas faire échouer l'opération métier appelante.
    sendSms: async ({ to, message, from }: { to: string, message: string, from?: string }): Promise<KeccelResult> => {
        if (!KECCEL_SMS_TOKEN) return { code: 500, message: "KECCEL_SMS_TOKEN n'est pas configurée dans l'environnement." };
        try {
            const { data, status, statusText } = await axios({
                method: 'POST',
                url: KECCEL_SMS_URL,
                data: {
                    token: KECCEL_SMS_TOKEN,
                    to: normalizeMobileRDC({ phone: to }),
                    message,
                    from: from || KECCEL_SMS_FROM,
                },
                headers: { 'Content-Type': 'application/json' },
            });
            if (status === 200 || status === 201) return { code: status, message: 'SMS envoyé avec succès.', data };
            return { code: status, message: statusText, data };
        } catch (error: any) {
            log(error?.toString());
            return { code: error?.response?.status || 500, message: "Erreur réseau/API lors de l'envoi du SMS.", data: error?.response?.data || error?.toString() };
        }
    },

    // GET /sms/delivery.asp - suivi DLR (best-effort, jamais bloquant)
    checkDeliveryStatus: async ({ reference }: { reference: string }): Promise<KeccelResult> => {
        if (!KECCEL_SMS_TOKEN) return { code: 500, message: "KECCEL_SMS_TOKEN n'est pas configurée dans l'environnement." };
        try {
            const { data, status, statusText } = await axios({
                method: 'GET',
                url: KECCEL_SMS_DELIVERY_URL,
                params: { token: KECCEL_SMS_TOKEN, reference },
            });
            return { code: status, message: status === 200 ? 'Statut de livraison récupéré.' : statusText, data };
        } catch (error: any) {
            log(error?.toString());
            return { code: error?.response?.status || 500, message: 'Erreur réseau/API lors du suivi de livraison.', data: error?.response?.data || error?.toString() };
        }
    },

    // GET /sms/balance.asp - solde SMS restant (best-effort)
    checkBalance: async (): Promise<KeccelResult> => {
        if (!KECCEL_SMS_TOKEN) return { code: 500, message: "KECCEL_SMS_TOKEN n'est pas configurée dans l'environnement." };
        try {
            const { data, status, statusText } = await axios({
                method: 'GET',
                url: KECCEL_SMS_BALANCE_URL,
                params: { token: KECCEL_SMS_TOKEN },
            });
            return { code: status, message: status === 200 ? 'Solde SMS récupéré.' : statusText, data };
        } catch (error: any) {
            log(error?.toString());
            return { code: error?.response?.status || 500, message: 'Erreur réseau/API lors de la vérification du solde SMS.', data: error?.response?.data || error?.toString() };
        }
    },
};
