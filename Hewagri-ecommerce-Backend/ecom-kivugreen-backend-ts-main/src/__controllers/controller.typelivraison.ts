import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Typelivraisons } from "../__models/model.typelivraison";
import { NextFunction, Request, Response } from "express";
import { UNITES_SERVICE } from "../__helpers/helper.transport";

/** Valide un service saisi dans l'admin ; `complet` = création (tous les champs requis). */
export function normaliserService(body: any, complet: boolean): { donnees?: Record<string, any>, erreur?: string } {
    const d: Record<string, any> = {}
    if (complet || body?.type !== undefined) {
        const type = String(body?.type ?? '').trim()
        if (!type) return { erreur: "Le nom du service est obligatoire." }
        d.type = type
    }
    if (complet || body?.description !== undefined) d.description = String(body?.description ?? '').trim()
    if (complet || body?.frais_livraison !== undefined) {
        const prix = Number(body?.frais_livraison)
        if (!Number.isFinite(prix) || prix < 0) return { erreur: "Le prix du service doit être un nombre positif (0 = gratuit)." }
        d.frais_livraison = prix
    }
    if (complet || body?.unite_tarif !== undefined) {
        const unite = String(body?.unite_tarif ?? 'forfait')
        if (!(UNITES_SERVICE as string[]).includes(unite)) return { erreur: "Unité de prix : forfait, kg ou sac." }
        d.unite_tarif = unite
    }
    if (complet || body?.quantite !== undefined) d.quantite = Math.max(1, parseInt(body?.quantite) || 1)
    if (complet || body?.lieux !== undefined) d.lieux = Array.isArray(body?.lieux) ? body.lieux : (body?.lieux ? String(body.lieux).split(',').map((l: string) => l.trim()).filter(Boolean) : [])
    if (!complet && Object.keys(d).length === 0) return { erreur: "Rien à modifier." }
    return { donnees: d }
}

export const __controllerTypelivraison = {
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Typelivraisons.findAndCountAll({
                where: {}
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Services de livraison facultatifs (chargement, déchargement, express…)
     * proposés au panier dans la ville choisie - prix au forfait, par kg ou
     * par sac (unite_tarif, voir montantService() dans helper.transport.ts).
     */
    add: async (req: Request, res: Response, next: NextFunction) => {
        const { donnees, erreur } = normaliserService(req.body, true)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const typel = await Typelivraisons.create(donnees as any)
            return Responder(res, HttpStatusCode.Ok, typel)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params
        if (!Number(id)) return Responder(res, HttpStatusCode.NotAcceptable, "Service introuvable.")
        const { donnees, erreur } = normaliserService(req.body, false)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const typel = await Typelivraisons.findOne({ where: { id } })
            if (!typel) return Responder(res, HttpStatusCode.NotFound, "Service introuvable.")
            await typel.update(donnees as any)
            return Responder(res, HttpStatusCode.Ok, typel)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params
        if (!id) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !frais_livraison || !quantite || !type || !description || !lieux")
        try {
            Typelivraisons.destroy({
                where: {
                    id
                }
            })
                .then((typel) => {
                    if (typel !== 0)
                        return Responder(res, HttpStatusCode.Ok, `Item successfuly deleted !`)
                    else return Responder(res, HttpStatusCode.Conflict, `Item with status ${id} was not found !`)
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}