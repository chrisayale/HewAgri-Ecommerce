import { Newsletters } from '../__models/model.newsletters';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { fillphone } from '../__helpers/helper.fillphone';
import { Responder } from '../__helpers/helper.responseserver';
import { Services } from '../__services/serives.all';
import { NextFunction, Response, Request } from 'express';
import { log } from 'console';
import { ServiceImage } from '../__services/services.images';
import { Carousels } from '../__models/model.carousel';
import { date } from '../__helpers/helper.moment';
import { normaliserAbonnement } from '../__helpers/helper.contact';

export const __controllerServices = {
    deletecarousel: async (req: Request, res: Response, next: NextFunction) => {
        const { id_carousel } = req.params;
        if (!id_carousel || isNaN(id_carousel as any)) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_carousel !")
        try {
            Carousels.findOne({
                where: {
                    status: 1,
                    id: id_carousel
                }
            })
                .then(car => {
                    if (car instanceof Carousels) {
                        car.destroy()
                            .then(_ => Responder(res, HttpStatusCode.Ok, `Item:::${id_carousel} successfuly deleted !`))
                            .catch(_ => Responder(res, HttpStatusCode.InternalServerError, "La bannière n'a pas pu être supprimée."))
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, `Item:::${id_carousel} not found !`)
                    }
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Modifie une bannière : titre, sous-titre, description (seuls champs
     * modifiables) et, si un fichier « carousel » est joint, l'image.
     */
    update: async (req: Request, res: Response, next: NextFunction) => {
        const { id_carousel } = req.params;
        if (!id_carousel || isNaN(id_carousel as any)) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_carousel !")
        const champs: Record<string, string> = {}
        for (const k of ['title', 'sub_title', 'description']) {
            if (req.body?.[k] !== undefined) champs[k] = String(req.body[k]).trim()
        }
        if (champs.title !== undefined && !champs.title) return Responder(res, HttpStatusCode.NotAcceptable, "Le titre est obligatoire.")
        const fichier = (req.files as any)?.carousel
        if (fichier && (Array.isArray(fichier) || !/^image\/(jpeg|png|webp|gif)$/.test(fichier.mimetype)))
            return Responder(res, HttpStatusCode.NotAcceptable, "Image JPG, PNG, WEBP ou GIF attendue.")
        if (!Object.keys(champs).length && !fichier) return Responder(res, HttpStatusCode.NotAcceptable, "Rien à modifier.")
        try {
            const car = await Carousels.findOne({ where: { status: 1, id: id_carousel } })
            if (!(car instanceof Carousels)) return Responder(res, HttpStatusCode.NotFound, `Item:::${id_carousel} not found !`)
            if (fichier) {
                const envoi: any = await new Promise((resolve) => ServiceImage.onUploadImage({
                    inputs: { file: req, saveas: 'image', type: 'carousel' },
                    callBack: (_err: any, done: any) => resolve(done),
                }))
                if (envoi?.code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "L'image n'a pas pu être enregistrée.")
                champs.carousel = envoi.data.fullpath
            }
            await car.update(champs as any)
            return Responder(res, HttpStatusCode.Ok, car)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listcarousels: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Carousels.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    status: 1
                }
            })
                .then(list => {
                    return Responder(res, HttpStatusCode.Ok, { count: list.length, rows: list })
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    addcarousel: async (req: Request, res: Response, next: NextFunction) => {
        const { title, description, sub_title } = req.body;
        if (!req.files) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least image of carousel !")
        const files = req.files as { [fieldname: string]: any[] };
        const carouselFile = files?.carousel?.[0];
        if (!carouselFile) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least image of carousel !")
        if (!title || !description) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least title, description, sub_title !")
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        try {
            ServiceImage.onUploadImage({
                inputs: {
                    file: req,
                    saveas: 'image',
                    type: 'carousel'
                },
                callBack: (err: any, done: any) => {
                    log(err, done)
                    if (done) {
                        const { code, message, data } = done
                        if (code === 200) {
                            const { filename, fullpath } = data;
                            Carousels.create({
                                createdBy: __id,
                                carousel: fullpath,
                                description,
                                title,
                                sub_title,
                                createdAt: date(),
                                status: 1
                            })
                                .then(car => {
                                    if (car instanceof Carousels) return Responder(res, HttpStatusCode.Ok, car)
                                    else return Responder(res, HttpStatusCode.BadRequest, car)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.InternalServerError, err)
                                })
                        } else {
                            return Responder(res, HttpStatusCode.InternalServerError, err)
                        }
                    } else {
                        return Responder(res, HttpStatusCode.InternalServerError, err)
                    }
                }
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    onsendsms: async (req: Request, res: Response, next: NextFunction) => {
        const { message, to } = req.body;
        // const p = await Services.calcProductPrice({ tva: 16, unit_price: 3500 })
        // log(p)
        try {
            Services.onSendSMS({
                to: fillphone({ phone: to }),
                content: message,
                is_flash: false
            })
                .then((sms: any) => {
                    const { code, message, data } = sms
                    return Responder(res, code, data)
                })
                .catch(er => {
                    return Responder(res, HttpStatusCode.InternalServerError, er)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Inscription publique à la newsletter (pied de page de kivugreen.cd).
     * Une adresse déjà inscrite reçoit la même réponse positive : on ne
     * révèle pas qui est abonné, et le visiteur n'est pas mis en échec.
     */
    subscribetonewsletter: async (req: Request, res: Response, next: NextFunction) => {
        const MERCI = "Merci ! Votre inscription est confirmée : vous recevrez nos prochaines nouvelles par email."
        const r = normaliserAbonnement(req.body)
        if (r.erreur) return Responder(res, HttpStatusCode.NotAcceptable, r.erreur)
        if (r.robot) return Responder(res, HttpStatusCode.Ok, MERCI)
        try {
            const existe = await Newsletters.findOne({ where: { email: r.email } })
            if (!existe) {
                const source = String(req.body?.source ?? '').slice(0, 60)
                await Newsletters.create({ email: r.email, description: source || 'site', createdAt: new Date() } as any)
            }
            return Responder(res, HttpStatusCode.Ok, MERCI)
        } catch (error: any) {
            // Double clic : la contrainte UNIQUE a déjà enregistré l'adresse.
            if (error?.name === 'SequelizeUniqueConstraintError') return Responder(res, HttpStatusCode.Ok, MERCI)
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "L'inscription n'a pas pu être enregistrée. Réessayez dans un instant.")
        }
    },
    /** Liste des abonnés (admin plateforme). */
    listenewsletter: async (req: Request, res: Response) => {
        try {
            const rows = await Newsletters.findAll({ attributes: ['id', 'email', 'description', 'createdAt'], order: [['id', 'DESC']], limit: 5000 })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du chargement des abonnés.")
        }
    },
    /** Désinscription d'une adresse (admin plateforme, à la demande de l'abonné). */
    supprimernewsletter: async (req: Request, res: Response) => {
        const id = Number(req.params.id)
        if (!Number.isInteger(id) || id <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "Identifiant invalide.")
        try {
            const n = await Newsletters.destroy({ where: { id }, force: true })
            return n ? Responder(res, HttpStatusCode.Ok, "Abonné retiré.") : Responder(res, HttpStatusCode.NotFound, "Abonné introuvable.")
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la suppression.")
        }
    }
}