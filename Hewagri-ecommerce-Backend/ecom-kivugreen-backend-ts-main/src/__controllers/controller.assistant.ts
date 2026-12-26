/** Assistant WhatsApp : réception des messages (service WhatsApp local) et réglages d'administration. */
import { Request, Response } from 'express'
import { log } from 'console'
import { HttpStatusCode as H } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { Services } from '../__services/serives.all'
import { cleServiceValide } from '../__services/services.whatsapp'
import { vocalDe } from '../__services/service.voix'
import { MessageRecu, clorreDemande, reglerAssistant, suiviAssistant, traiterMessage } from '../__services/service.assistant'

const compte = (req: Request) => Number((req as any).currentuser?.__id) || 0

export const __controllerAssistant = {
    /** Appelée par le service WhatsApp du même serveur, avec la clé partagée. Le corps n'est jamais journalisé. */
    message: async (req: Request, res: Response) => {
        const b = req.body as any
        const telephone = String(b?.telephone ?? '').replace(/\D/g, ''), id = String(b?.id ?? '').slice(0, 120)
        if (!id || !/^\d{8,15}$/.test(telephone) || !['texte', 'photo', 'position', 'autre'].includes(b?.genre)) return res.status(H.BadRequest).json({ reponses: [] })
        const p = b.position, position = Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? { lat: p.lat, lon: p.lon, en_direct: p.en_direct === true } : undefined
        const m: MessageRecu = {
            id, telephone, genre: b.genre === 'position' && !position ? 'autre' : b.genre, position, nom: String(b.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || undefined, texte: String(b.texte ?? '').trim().slice(0, 1500),
            de_nous: b.de_nous === true, accepte_images: b.accepte_images === true, accepte_audio: b.accepte_audio === true, photo: typeof b.photo === 'string' && b.photo ? b.photo : undefined,
        }
        try { return res.status(H.Ok).json(await traiterMessage(m)) } catch (e: any) { log('Assistant WhatsApp :', e?.message); return res.status(H.InternalServerError).json({ reponses: [] }) }
    },
    /** Vocal annoncé par une réponse : attend la fin de sa fabrication. */
    audio: async (req: Request, res: Response) => {
        const vocal = await vocalDe(String((req.body as any)?.jeton ?? '')).catch(() => null)
        return vocal ? res.status(H.Ok).json(vocal) : res.status(H.NotFound).json({})
    },
    cleObligatoire: (req: Request, res: Response, next: () => void) => (cleServiceValide(req.headers['x-cle-service']) ? next() : res.status(H.Unauthorized).json({ reponses: [] })),

    suivi: async (_req: Request, res: Response) => {
        try { return Responder(res, H.Ok, await suiviAssistant()) } catch (e: any) { log(e?.message); return Responder(res, H.InternalServerError, "L'assistant ne peut pas être chargé.") }
    },
    regler: async (req: Request, res: Response) => {
        if (typeof req.body?.actif !== 'boolean') return Responder(res, H.NotAcceptable, 'Indiquez si l’assistant doit répondre.')
        try {
            await reglerAssistant(req.body.actif, compte(req))
            Services.enregistrerAudit({ entite: 'Assistant', id_entite: 1, action: req.body.actif ? 'activation_assistant_whatsapp' : 'arret_assistant_whatsapp', id_acteur: compte(req) || undefined, avant: null, apres: { actif: req.body.actif }, contexte: 'configurations' } as any).then(() => { }).catch(() => { })
            return Responder(res, H.Ok, req.body.actif ? "L'assistant répond maintenant sur WhatsApp." : "L'assistant est éteint.")
        } catch (e: any) { log(e?.message); return Responder(res, H.InternalServerError, "Le réglage n'a pas été enregistré.") }
    },
    clorre: async (req: Request, res: Response) => {
        try { return (await clorreDemande(Number(req.params.id) || 0)) ? Responder(res, H.Ok, 'Demande marquée comme traitée.') : Responder(res, H.NotFound, 'Demande introuvable.') }
        catch (e: any) { log(e?.message); return Responder(res, H.InternalServerError, "La demande n'a pas pu être mise à jour.") }
    },
}
