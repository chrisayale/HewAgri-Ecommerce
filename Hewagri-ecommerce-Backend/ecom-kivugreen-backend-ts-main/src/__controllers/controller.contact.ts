import { Request, Response } from "express";
import nodemailer from 'nodemailer';
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { CONTACT_HEWAGRI, courrielNotification, MessageSaisi, normaliserMessage, SUJETS_CONTACT } from "../__helpers/helper.contact";
import { ipClient } from "../__middlewares/middleware.ratelimit";
import { MessagesContact } from "../__models/model.messagescontact";

const MERCI = "Merci ! Votre message est bien arrivé. Notre équipe vous répond au plus vite."

/**
 * Notification par courriel à l'équipe. Compte d'envoi dans le .env du
 * serveur (CONTACT_SMTP_USER / CONTACT_SMTP_PASS : adresse Gmail et mot de
 * passe d'application) - jamais dans le code. Sans ce compte, le message
 * reste enregistré et visible dans l'admin : rien n'est perdu.
 */
const notifierEquipe = async (m: MessageSaisi, id: number): Promise<boolean> => {
    const { CONTACT_SMTP_USER, CONTACT_SMTP_PASS, CONTACT_EMAIL } = process.env
    if (!CONTACT_SMTP_USER || !CONTACT_SMTP_PASS) return false
    const c = courrielNotification(m, id)
    const transport = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: CONTACT_SMTP_USER, pass: CONTACT_SMTP_PASS },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    })
    await transport.sendMail({
        from: `"HewAgri — kivugreen.cd" <${CONTACT_SMTP_USER}>`,
        to: CONTACT_EMAIL || CONTACT_HEWAGRI.email,
        replyTo: { name: m.nom, address: m.email },
        subject: c.subject, text: c.text, html: c.html,
    })
    return true
}

export const __controllerContact = {
    // Public : formulaire « Nous contacter » (limité par IP, voir routes.contact.ts).
    envoyer: async (req: Request, res: Response) => {
        const r = normaliserMessage(req.body)
        if (r.erreur !== undefined || !r.message) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        // Champ piège rempli : un robot. Réponse identique, rien d'enregistré.
        if (r.robot) return Responder(res, HttpStatusCode.Ok, MERCI)
        const saisi = r.message
        try {
            const cree = await MessagesContact.create({ ...saisi, statut: 'nouveau', email_envoye: false, ip: ipClient(req).slice(0, 64) })
            notifierEquipe(saisi, Number(cree.id))
                .then((envoye) => (envoye ? cree.update({ email_envoye: true }) : null))
                .catch((e) => log('[contact] notification courriel échouée :', e?.message || e))
            return Responder(res, HttpStatusCode.Ok, MERCI)
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, `Votre message n'a pas pu être enregistré. Réessayez, ou écrivez-nous sur WhatsApp au ${CONTACT_HEWAGRI.telephone}.`)
        }
    },

    // Admin : boîte de réception.
    listeAdmin: async (_req: Request, res: Response) => {
        try {
            const rows = await MessagesContact.findAll({ order: [['id', 'DESC']], limit: 500 })
            return Responder(res, HttpStatusCode.Ok, {
                sujets: SUJETS_CONTACT,
                notification_active: Boolean(process.env.CONTACT_SMTP_USER && process.env.CONTACT_SMTP_PASS),
                rows: rows.map((r) => ({ ...r.toJSON(), sujet_libelle: SUJETS_CONTACT[r.sujet] || r.sujet })),
            })
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les messages.")
        }
    },

    changerStatut: async (req: Request, res: Response) => {
        const statut = String(req.body?.statut || '')
        if (!['nouveau', 'traite'].includes(statut)) return Responder(res, HttpStatusCode.NotAcceptable, "Statut inconnu : nouveau ou traite.")
        try {
            const m = await MessagesContact.findByPk(Number(req.params.id))
            if (!m) return Responder(res, HttpStatusCode.NotFound, "Message introuvable.")
            await m.update({ statut })
            return Responder(res, HttpStatusCode.Ok, m.toJSON())
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de modifier le message.")
        }
    },

    supprimer: async (req: Request, res: Response) => {
        try {
            const m = await MessagesContact.findByPk(Number(req.params.id))
            if (!m) return Responder(res, HttpStatusCode.NotFound, "Message introuvable.")
            await m.destroy()
            return Responder(res, HttpStatusCode.Ok, "Message supprimé.")
        } catch (e) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de supprimer le message.")
        }
    },
}
