import { Request, Response } from "express";
import { log } from "console";
import { QueryTypes } from "sequelize";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { CATEGORIES_DIFFUSION, personnaliser, preparerDestinataires, validerDiffusion, type Destinataire } from "../__helpers/helper.diffusion";
import { normaliserCanal } from "../__helpers/helper.canauxmessagerie";
import { SmsLogs } from "../__models/model.smslogs";
import { Transporteurs } from "../__models/model.transporteurs";
import { Banks } from "../__models/model.banks";
import { Partenaires } from "../__models/model.partenaires";
import { Services } from "../__services/serives.all";
import { WhatsAppService } from "../__services/services.whatsapp";

/**
 * Messages groupés de l'administration (WhatsApp, SMS ou les deux) vers une
 * ou plusieurs coopératives, agriculteurs, clients, transporteurs, banques,
 * partenaires, membres de l'équipe ou autres utilisateurs.
 *
 * L'envoi part en arrière-plan (réponse immédiate avec une référence
 * DIF-…) : un message à la fois, espacés, pour ne pas faire bloquer le
 * numéro WhatsApp. Chaque tentative est journalisée dans SmsLogs
 * (contexte 'diffusion', reference_liee = la référence) : c'est l'historique.
 */
const CONTEXTE = 'diffusion'
const PAUSE_MS = 1500
const enCours = new Map<string, { total: number, traites: number, reussis: number }>()
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms))
const q = (sql: string) => SmsLogs.sequelize!.query<any>(sql, { type: QueryTypes.SELECT })

const ROLES_EQUIPE = [1, 2, 3, 4] // super_admin, admin, manager, agent
const ROLE_CLIENT = 5

export const __controllerDiffusions = {
    /** Tous les destinataires possibles, par catégorie, avec leur numéro. */
    destinataires: async (_req: Request, res: Response) => {
        try {
            const nomUser = "TRIM(CONCAT_WS(' ', u.prenom, u.nom, u.postnom))"
            const [cooperatives, agriculteurs, clients, equipe, autres, transporteurs, banques, partenaires, whatsapp] = await Promise.all([
                q(`SELECT c.id, c.cooperative AS nom, c.sigle, c.phone, c.statut, p.province AS detail
                   FROM __tbl_ecom_cooperatives c LEFT JOIN __tbl_ecom_provinces p ON p.id = c.id_province ORDER BY c.cooperative`),
                q(`SELECT u.id, ${nomUser} AS nom, u.phone, GROUP_CONCAT(DISTINCT c.cooperative ORDER BY c.cooperative SEPARATOR ', ') AS detail,
                          GROUP_CONCAT(DISTINCT c.id) AS ids_cooperatives
                   FROM __tbl_ecom_hasmembers m JOIN __tbl_ecom_users u ON u.id = m.TblEcomUserId
                   JOIN __tbl_ecom_cooperatives c ON c.id = m.TblEcomCooperativeId
                   GROUP BY u.id ORDER BY nom`),
                q(`SELECT u.id, ${nomUser} AS nom, u.phone, u.email AS detail FROM __tbl_ecom_users u
                   WHERE EXISTS (SELECT 1 FROM __tbl_ecom_hasroles r WHERE r.TblEcomUserId = u.id AND r.TblEcomRoleId = ${ROLE_CLIENT})
                     AND NOT EXISTS (SELECT 1 FROM __tbl_ecom_hasmembers m WHERE m.TblEcomUserId = u.id) ORDER BY nom`),
                q(`SELECT u.id, ${nomUser} AS nom, u.phone, GROUP_CONCAT(DISTINCT ro.role ORDER BY ro.id SEPARATOR ', ') AS detail
                   FROM __tbl_ecom_users u JOIN __tbl_ecom_hasroles r ON r.TblEcomUserId = u.id JOIN __tbl_ecom_roles ro ON ro.id = r.TblEcomRoleId
                   WHERE r.TblEcomRoleId IN (${ROLES_EQUIPE.join(',')}) GROUP BY u.id ORDER BY nom`),
                q(`SELECT u.id, ${nomUser} AS nom, u.phone, GROUP_CONCAT(DISTINCT ro.role SEPARATOR ', ') AS detail
                   FROM __tbl_ecom_users u LEFT JOIN __tbl_ecom_hasroles r ON r.TblEcomUserId = u.id LEFT JOIN __tbl_ecom_roles ro ON ro.id = r.TblEcomRoleId
                   WHERE NOT EXISTS (SELECT 1 FROM __tbl_ecom_hasmembers m WHERE m.TblEcomUserId = u.id)
                     AND NOT EXISTS (SELECT 1 FROM __tbl_ecom_hasroles r2 WHERE r2.TblEcomUserId = u.id AND r2.TblEcomRoleId IN (${[...ROLES_EQUIPE, ROLE_CLIENT].join(',')}))
                   GROUP BY u.id ORDER BY nom`),
                Transporteurs.findAll({ attributes: ['id', 'nom', 'phone', 'statut', 'contact_nom'], order: [['nom', 'ASC']], raw: true }),
                Banks.findAll({ attributes: ['id', 'bank', 'phone', 'statut'], order: [['bank', 'ASC']], raw: true }),
                Partenaires.findAll({ attributes: ['id', 'nom', 'phone', 'statut', 'type'], order: [['nom', 'ASC']], raw: true }),
                WhatsAppService.statut().catch(() => ({ etat: 'indisponible' })),
            ])
            const tel = (p: any) => (p ? String(p).trim() : null)
            const liste = (rows: any[], f: (r: any) => any) => rows.map((r) => ({ ...f(r), phone: tel(r.phone) }))
            return Responder(res, HttpStatusCode.Ok, {
                libelles: CATEGORIES_DIFFUSION,
                whatsapp: { etat: (whatsapp as any).etat, numero: (whatsapp as any).numero },
                categories: {
                    cooperatives: liste(cooperatives, (r) => ({ id: r.id, nom: r.sigle ? `${r.nom} (${r.sigle})` : r.nom, detail: r.detail, statut: r.statut })),
                    agriculteurs: liste(agriculteurs, (r) => ({ id: r.id, nom: r.nom, detail: r.detail, ids_cooperatives: String(r.ids_cooperatives || '').split(',').map(Number).filter(Boolean) })),
                    clients: liste(clients, (r) => ({ id: r.id, nom: r.nom, detail: r.detail })),
                    transporteurs: liste(transporteurs as any[], (r) => ({ id: r.id, nom: r.nom, detail: r.contact_nom, statut: r.statut })),
                    banques: liste(banques as any[], (r) => ({ id: r.id, nom: r.bank, statut: r.statut })),
                    partenaires: liste(partenaires as any[], (r) => ({ id: r.id, nom: r.nom, detail: r.type, statut: r.statut })),
                    equipe: liste(equipe, (r) => ({ id: r.id, nom: r.nom, detail: r.detail })),
                    autres: liste(autres, (r) => ({ id: r.id, nom: r.nom, detail: r.detail })),
                },
            })
        } catch (error) {
            log('Destinataires diffusion ==> ', error)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger les destinataires.")
        }
    },

    /** Lance l'envoi en arrière-plan et répond tout de suite. */
    envoyer: async (req: Request, res: Response) => {
        const { message, canal, destinataires } = req.body || {}
        const { valides, invalides, doublons } = preparerDestinataires(destinataires)
        const erreur = validerDiffusion({ message, canal, destinataires: valides })
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)

        const texte = String(message).trim()
        const reference = `DIF-${Date.now().toString(36).toUpperCase()}`
        const suivi = { total: valides.length, traites: 0, reussis: 0 }
        enCours.set(reference, suivi)
        const { currentuser } = req as any
        Services.enregistrerAudit({
            entite: 'Diffusion', id_entite: 0, action: 'envoi_message_groupe', acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
            avant: null, apres: { reference, canal, total: valides.length, invalides, doublons }, contexte: CONTEXTE,
        } as any).then(() => { }).catch(() => { })

        Responder(res, HttpStatusCode.Ok, { reference, total: valides.length, invalides, doublons })

        // Arrière-plan : jamais d'exception non rattrapée.
        ; (async () => {
            for (const d of valides) {
                try {
                    await Services.onSendSMS({
                        to: d.phone, content: personnaliser(texte, d as Destinataire), is_flash: false,
                        nature: 'notification', contexte: CONTEXTE, reference, canal: normaliserCanal(canal),
                    })
                    suivi.reussis++
                } catch (e) { /* échec déjà journalisé dans SmsLogs */ }
                suivi.traites++
                await attendre(PAUSE_MS)
            }
            log(`Diffusion ${reference} : ${suivi.reussis}/${suivi.total} envoyés`)
            setTimeout(() => enCours.delete(reference), 10 * 60 * 1000)
        })().catch((e) => log('Diffusion ==> ', e))
    },

    /** Les envois passés (regroupés par référence) + ceux en cours. */
    historique: async (_req: Request, res: Response) => {
        try {
            const rows = await q(`SELECT reference_liee AS reference, MIN(createdAt) AS debut, MAX(createdAt) AS fin,
                       COUNT(DISTINCT telephone) AS destinataires,
                       COUNT(DISTINCT CASE WHEN statut_envoi = 'succes' THEN telephone END) AS reussis,
                       SUM(canal = 'whatsapp' AND statut_envoi = 'succes') AS par_whatsapp,
                       SUM(canal = 'sms' AND statut_envoi = 'succes') AS par_sms,
                       MIN(id) AS premier
                FROM __tbl_ecom_smslogs WHERE contexte = '${CONTEXTE}' AND reference_liee IS NOT NULL
                GROUP BY reference_liee ORDER BY debut DESC LIMIT 100`)
            const premiers = rows.length
                ? await SmsLogs.findAll({ where: { id: rows.map((r: any) => r.premier) } as any, attributes: ['id', 'contenu'], raw: true })
                : []
            const apercu = new Map((premiers as any[]).map((p) => [p.id, p.contenu]))
            const envois: any[] = rows.map((r: any) => {
                const s = enCours.get(r.reference)
                return {
                    reference: r.reference, debut: r.debut, fin: r.fin, apercu: apercu.get(r.premier) || '',
                    destinataires: Number(r.destinataires), reussis: Number(r.reussis), par_whatsapp: Number(r.par_whatsapp || 0), par_sms: Number(r.par_sms || 0),
                    ...(s ? { total: s.total, traites: s.traites, en_cours: s.traites < s.total } : { en_cours: false }),
                }
            })
            // Envois lancés dont aucune tentative n'est encore journalisée.
            for (const [reference, s] of Array.from(enCours.entries())) {
                if (!envois.some((e) => e.reference === reference))
                    envois.unshift({ reference, debut: null, apercu: '', destinataires: 0, reussis: 0, par_whatsapp: 0, par_sms: 0, total: s.total, traites: s.traites, en_cours: s.traites < s.total })
            }
            return Responder(res, HttpStatusCode.Ok, envois)
        } catch (error) {
            log('Historique diffusion ==> ', error)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger l'historique.")
        }
    },

    /** Détail d'un envoi : chaque tentative, par numéro. */
    detail: async (req: Request, res: Response) => {
        const reference = String(req.params.reference || '')
        if (!/^DIF-[A-Z0-9]+$/.test(reference)) return Responder(res, HttpStatusCode.NotAcceptable, "Référence invalide.")
        try {
            const rows = await SmsLogs.findAll({
                where: { contexte: CONTEXTE, reference_liee: reference } as any,
                attributes: ['id', 'telephone', 'canal', 'statut_envoi', 'code_erreur', 'createdAt', 'contenu'], order: [['id', 'ASC']], raw: true,
            })
            return Responder(res, HttpStatusCode.Ok, rows)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
