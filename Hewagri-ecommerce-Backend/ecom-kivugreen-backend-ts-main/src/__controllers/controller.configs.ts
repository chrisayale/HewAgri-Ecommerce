import { Configs } from "../__models/model.configs";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { Request, Response } from "express";
import { WhatsAppService } from "../__services/services.whatsapp";
import { CANAL_PAR_DEFAUT, estCanal, normaliserCanal, LIBELLES_CANAUX } from "../__helpers/helper.canauxmessagerie";
import { fillphone } from "../__helpers/helper.fillphone";

// Default configuration values
const DEFAULT_CONFIG = {
    taux_change: 2800,      // Default CDF to USD rate
    commission_price: 2.5,  // Default commission percentage
    prix_carte_membre: 5000, // Default carte membre price, CDF
    prix_carte_cooperative: 15000, // Default carte coopérative price, CDF
    penalite_refus_commande: 10000, // Default penalty, CDF
    reversement_api_actif: false,
    whatsapp_contact: "",
    prix_livraison_entrepot: 0,
    prix_livraison_proximite: 0,
    prix_livraison_domicile: 0,
    canal_otp: CANAL_PAR_DEFAUT,
    canal_notifications: CANAL_PAR_DEFAUT,
    maintenance_active: false,
};

/* Mode maintenance du site public : textes par défaut et limites. */
export const MAINTENANCE_PAR_DEFAUT = {
    titre: "Nous améliorons HewAgri",
    message: "Le site est en maintenance pour quelques instants. Merci de votre patience : nous revenons très vite.",
};
const MAX_TITRE = 120;
const MAX_MESSAGE = 1000;

/** Vue publique du mode maintenance (jamais d'autre réglage exposé). */
export const vueMaintenance = (config: any) => ({
    active: Boolean(config?.maintenance_active),
    titre: (config?.maintenance_titre || '').trim() || MAINTENANCE_PAR_DEFAUT.titre,
    message: (config?.maintenance_message || '').trim() || MAINTENANCE_PAR_DEFAUT.message,
    fin: config?.maintenance_fin || null,
    depuis: config?.maintenance_active ? (config?.maintenance_depuis || null) : null,
});

const acteur = (req: Request) => {
    const { currentuser } = req as any
    return { acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(',') }
}

export const __controllerConfigs = {
    add: async (req: Request, res: Response) => {
        const { taux_change, commission_price, prix_carte_membre, prix_carte_cooperative, penalite_refus_commande, reversement_api_actif, whatsapp_contact, prix_livraison_entrepot, prix_livraison_proximite, prix_livraison_domicile } = req.body;
        const { currentuser } = req as any
        if (!taux_change || !commission_price) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !taux_change || !commission_price")
        try {
            // Antifraude/traçabilité : les tarifs/devises affectent TOUTE
            // commande future, voir helper.auditlog.ts - on capture l'état
            // avant/après pour pouvoir reconstituer qui a changé quoi.
            const avant = await Configs.findOne({ order: [['id', 'DESC']] })

            // Use upsert to create or update the config record. prix_carte_membre /
            // prix_carte_cooperative / penalite_refus_commande / reversement_api_actif
            // sont optionnels ici pour ne pas casser les anciens appels qui
            // n'envoient que taux_change/commission_price - ils gardent alors
            // leur valeur précédente (upsert ne touche pas une colonne omise).
            const [config] = await Configs.upsert({
                id: 1,
                taux_change: parseFloat(taux_change),
                commission_price: parseFloat(commission_price),
                ...(prix_carte_membre !== undefined ? { prix_carte_membre: parseFloat(prix_carte_membre) } : {}),
                ...(prix_carte_cooperative !== undefined ? { prix_carte_cooperative: parseFloat(prix_carte_cooperative) } : {}),
                ...(penalite_refus_commande !== undefined ? { penalite_refus_commande: parseFloat(penalite_refus_commande) } : {}),
                ...(reversement_api_actif !== undefined ? { reversement_api_actif: reversement_api_actif === true || reversement_api_actif === 'true' } : {}),
                ...(whatsapp_contact !== undefined ? { whatsapp_contact } : {}),
                ...(prix_livraison_entrepot !== undefined ? { prix_livraison_entrepot: parseFloat(prix_livraison_entrepot) } : {}),
                ...(prix_livraison_proximite !== undefined ? { prix_livraison_proximite: parseFloat(prix_livraison_proximite) } : {}),
                ...(prix_livraison_domicile !== undefined ? { prix_livraison_domicile: parseFloat(prix_livraison_domicile) } : {}),
            }, {
                returning: true
            });

            Services.enregistrerAudit({
                entite: 'Configs', id_entite: config?.toJSON ? (config.toJSON() as any)?.id : 1, action: 'modification_tarifs',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: avant?.toJSON ? avant.toJSON() : avant, apres: config?.toJSON ? config.toJSON() : config,
                contexte: 'configurations',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, config)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /* -------------------------------------------------------------- */
    /*  OTP et notifications : canaux et connexion WhatsApp (super_admin) */
    /* -------------------------------------------------------------- */

    /** Réglage des canaux + état du numéro WhatsApp. */
    messagerie: async (req: Request, res: Response) => {
        try {
            const [canaux, whatsapp] = await Promise.all([Services.lireCanauxMessagerie(), WhatsAppService.statut()])
            return Responder(res, HttpStatusCode.Ok, { ...canaux, libelles: LIBELLES_CANAUX, whatsapp })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    modifierMessagerie: async (req: Request, res: Response) => {
        const { canal_otp, canal_notifications } = req.body || {}
        if (!estCanal(canal_otp) || !estCanal(canal_notifications))
            return Responder(res, HttpStatusCode.NotAcceptable, { message: "Choisissez « whatsapp », « sms » ou « les_deux » pour les codes et pour les notifications." })
        try {
            const avant = await Services.lireCanauxMessagerie()
            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            if (config) await config.update({ canal_otp, canal_notifications })
            else await Configs.create({ ...DEFAULT_CONFIG, id: 1, canal_otp, canal_notifications } as any)
            Services.oublierCanauxMessagerie()
            Services.enregistrerAudit({
                entite: 'Configs', id_entite: (config?.toJSON() as any)?.id || 1, action: 'modification_canaux_messagerie',
                ...acteur(req), avant, apres: { canal_otp, canal_notifications }, contexte: 'configurations',
            }).then(() => { }).catch(() => { })
            return Responder(res, HttpStatusCode.Ok, { canal_otp: normaliserCanal(canal_otp), canal_notifications: normaliserCanal(canal_notifications) })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Lance l'appairage : renvoie le QR code à scanner depuis le téléphone. */
    connecterWhatsApp: async (req: Request, res: Response) => {
        const statut = await WhatsAppService.connecter()
        Services.enregistrerAudit({ entite: 'WhatsApp', id_entite: 1, action: 'connexion_whatsapp', ...acteur(req), avant: null, apres: { etat: statut.etat }, contexte: 'configurations' }).then(() => { }).catch(() => { })
        return Responder(res, statut.etat === 'indisponible' ? HttpStatusCode.ServiceUnavailable : HttpStatusCode.Ok, statut)
    },

    deconnecterWhatsApp: async (req: Request, res: Response) => {
        const avant = await WhatsAppService.statut()
        const statut = await WhatsAppService.deconnecter()
        Services.enregistrerAudit({ entite: 'WhatsApp', id_entite: 1, action: 'deconnexion_whatsapp', ...acteur(req), avant: { numero: avant.numero }, apres: { etat: statut.etat }, contexte: 'configurations' }).then(() => { }).catch(() => { })
        return Responder(res, statut.etat === 'indisponible' ? HttpStatusCode.ServiceUnavailable : HttpStatusCode.Ok, statut)
    },

    /** Message de test par WhatsApp uniquement (sans SMS de secours). */
    testerWhatsApp: async (req: Request, res: Response) => {
        const telephone = typeof req.body?.telephone === 'string' ? req.body.telephone.trim() : ''
        if (telephone.replace(/\D/g, '').length < 9)
            return Responder(res, HttpStatusCode.NotAcceptable, { message: "Saisissez un numéro de téléphone valide." })
        const r = await WhatsAppService.envoyer({
            to: fillphone({ phone: telephone }),
            message: "Message de test HewAgri : les notifications WhatsApp fonctionnent.",
        })
        if (r.code === 200) return Responder(res, HttpStatusCode.Ok, { message: `Message de test envoyé par WhatsApp au ${telephone}.` })
        return Responder(res, r.code === 404 ? HttpStatusCode.NotFound : HttpStatusCode.ServiceUnavailable, { message: r.message })
    },

    /* -------------------------------------------------------------- */
    /*  Mode maintenance du site public                               */
    /* -------------------------------------------------------------- */

    /** Public : le site e-commerce l'interroge pour savoir s'il doit afficher la page de maintenance. */
    maintenance: async (req: Request, res: Response) => {
        try {
            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            // Jamais mis en cache par un navigateur ou un proxy : la bascule doit être immédiate.
            res.setHeader('Cache-Control', 'no-store')
            return Responder(res, HttpStatusCode.Ok, vueMaintenance(config?.toJSON ? config.toJSON() : config))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** super_admin : active / désactive la maintenance et règle les textes affichés. */
    modifierMaintenance: async (req: Request, res: Response) => {
        const { active, titre, message, fin } = req.body || {}
        if (typeof active !== 'boolean')
            return Responder(res, HttpStatusCode.NotAcceptable, { message: "Indiquez si la maintenance est activée (oui ou non)." })
        const t = typeof titre === 'string' ? titre.trim() : ''
        const m = typeof message === 'string' ? message.trim() : ''
        if (t.length > MAX_TITRE) return Responder(res, HttpStatusCode.NotAcceptable, { message: `Le titre ne doit pas dépasser ${MAX_TITRE} caractères.` })
        if (m.length > MAX_MESSAGE) return Responder(res, HttpStatusCode.NotAcceptable, { message: `Le message ne doit pas dépasser ${MAX_MESSAGE} caractères.` })
        let dateFin: Date | null = null
        if (fin !== undefined && fin !== null && fin !== '') {
            dateFin = new Date(fin)
            if (isNaN(dateFin.getTime())) return Responder(res, HttpStatusCode.NotAcceptable, { message: "La date de retour prévue n'est pas valide." })
        }
        try {
            const config = await Configs.findOne({ order: [['id', 'DESC']] })
            const avant = config?.toJSON ? vueMaintenance(config.toJSON()) : vueMaintenance(null)
            const dejaActive = Boolean((config?.toJSON() as any)?.maintenance_active)
            const champs = {
                maintenance_active: active,
                maintenance_titre: t || null,
                maintenance_message: m || null,
                maintenance_fin: dateFin,
                // La date d'activation reste celle de la première activation tant que la maintenance dure.
                maintenance_depuis: active ? (dejaActive ? (config?.toJSON() as any)?.maintenance_depuis || new Date() : new Date()) : null,
            }
            let resultat: any
            if (config) resultat = await config.update(champs)
            else resultat = await Configs.create({ ...DEFAULT_CONFIG, id: 1, ...champs } as any)
            const apres = vueMaintenance(resultat?.toJSON ? resultat.toJSON() : { ...champs })
            Services.enregistrerAudit({
                entite: 'Configs', id_entite: (config?.toJSON() as any)?.id || 1,
                action: active ? (dejaActive ? 'modification_maintenance' : 'activation_maintenance') : 'desactivation_maintenance',
                ...acteur(req), avant, apres, contexte: 'configurations',
            }).then(() => { }).catch(() => { })
            return Responder(res, HttpStatusCode.Ok, apres)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    get: async (req: Request, res: Response) => {
        try {
            const config = await Configs.findOne({
                limit: 1,
                order: [['id', 'desc']]
            });

            if (config) {
                return Responder(res, HttpStatusCode.Ok, config);
            } else {
                // Return default configuration if none exists
                return Responder(res, HttpStatusCode.Ok, DEFAULT_CONFIG);
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}