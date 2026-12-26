import { Request, Response } from "express";
import { DepensesProduction } from "../__models/model.depensesproduction";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Credits } from "../__models/model.credits";
import { Hasmembers } from "../__models/model.hasmembers";
import { Stocks } from "../__models/model.stocks";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Unites } from "../__models/model.unitemesures";
import { Configs } from "../__models/model.configs";
import { montantCreditCdf } from "../__helpers/helper.cashflowbancable";
import { posteDepenseValide, calculerCashFlowSaison, repartirCreditsSaison, resumerLivraisonsSaison, livraisonDansSaison } from "../__helpers/helper.cashflowsaison";
import { log } from "console";

/**
 * Dépenses de production saisonnières + cash flow (voir
 * helper.cashflowsaison.ts). Accessible au MEMBRE concerné lui-même
 * (espace agriculteur E-commerce) ou à un responsable de SA coopérative
 * (POS) - jamais aux données d'un AUTRE membre/coopérative.
 */

function resoudreAccesMembre(req: Request, id_user: number): { autorise: boolean, id_cooperative?: number, motif_rejet?: string } {
    const { currentuser } = req as any
    const roles: number[] = currentuser?.roles || []
    const estLeMembreLuiMeme = currentuser?.__id === id_user
    if (roles.includes(1)) return { autorise: true, id_cooperative: req.body?.id_cooperative || req.query?.id_cooperative ? parseInt(req.body?.id_cooperative || req.query?.id_cooperative) : undefined }
    if (estLeMembreLuiMeme) return { autorise: true, id_cooperative: req.body?.id_cooperative || req.query?.id_cooperative ? parseInt(req.body?.id_cooperative || req.query?.id_cooperative) : currentuser?.id_cooperative }
    if (!roles.some((r: number) => [2, 3].includes(r))) return { autorise: false, motif_rejet: "Réservé au membre concerné ou à un responsable de sa coopérative." }
    if (!currentuser?.id_cooperative) return { autorise: false, motif_rejet: "Aucune coopérative associée à votre compte." }
    return { autorise: true, id_cooperative: currentuser.id_cooperative }
}

export const __controllerDepensesProduction = {
    add: async (req: Request, res: Response) => {
        const { id_user, poste, montant, currency, campagne, annee, description } = req.body
        if (!id_user || !poste || !montant || !annee) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : id_user, poste, montant, annee.")
        if (!posteDepenseValide(poste)) return Responder(res, HttpStatusCode.NotAcceptable, "Poste de dépense invalide.")
        if (parseFloat(montant) <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "Le montant doit être supérieur à 0.")

        const acces = resoudreAccesMembre(req, parseInt(id_user))
        if (!acces.autorise) return Responder(res, HttpStatusCode.Forbidden, acces.motif_rejet)
        if (!acces.id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative requis.")

        try {
            // Vérifie que ce membre appartient bien à la coopérative visée
            // (multi-appartenance comprise) avant toute création.
            const adhesion = await Hasmembers.findOne({ where: { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: acces.id_cooperative } })
            if (!adhesion) return Responder(res, HttpStatusCode.Forbidden, "Ce membre n'appartient pas à cette coopérative.")

            const depense = await DepensesProduction.create({
                poste, montant: parseFloat(montant), currency: currency || 'CDF',
                campagne: campagne || undefined, annee: parseInt(annee), description: description || undefined,
                TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: acces.id_cooperative,
                createdby: (req as any).currentuser?.__id,
            })
            return Responder(res, HttpStatusCode.Ok, depense)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    // Suppression d'une dépense saisie par erreur : mêmes règles d'accès que
    // la saisie, et uniquement dans la coopérative de l'appelant.
    remove: async (req: Request, res: Response) => {
        const { id } = req.params as any
        if (!id) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id.")
        try {
            const depense = await DepensesProduction.findOne({ where: { id: parseInt(id) } })
            if (!depense) return Responder(res, HttpStatusCode.NotFound, "Dépense introuvable.")
            const d = depense.toJSON() as any
            const acces = resoudreAccesMembre(req, Number(d.TblEcomUserId))
            if (!acces.autorise) return Responder(res, HttpStatusCode.Forbidden, acces.motif_rejet)
            const estSuperAdmin = ((req as any).currentuser?.roles || []).includes(1)
            if (!estSuperAdmin && acces.id_cooperative && Number(d.TblEcomCooperativeId) !== Number(acces.id_cooperative)) {
                return Responder(res, HttpStatusCode.Forbidden, "Cette dépense appartient à une autre coopérative.")
            }
            await depense.destroy()
            return Responder(res, HttpStatusCode.Ok, { id: d.id, supprime: true })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    listbymember: async (req: Request, res: Response) => {
        const { id_user } = req.params as any
        const { campagne, annee, id_cooperative: idCoopQuery } = req.query as any
        if (!id_user) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_user.")
        const acces = resoudreAccesMembre(req, parseInt(id_user))
        if (!acces.autorise) return Responder(res, HttpStatusCode.Forbidden, acces.motif_rejet)
        const id_cooperative = acces.id_cooperative || (idCoopQuery ? parseInt(idCoopQuery) : undefined)
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative requis.")

        try {
            const where: any = { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: id_cooperative }
            if (campagne) where.campagne = campagne
            if (annee) where.annee = parseInt(annee)
            const rows = await DepensesProduction.findAll({ where, order: [['id', 'DESC']] })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    cashflow: async (req: Request, res: Response) => {
        const { id_user } = req.params as any
        const { campagne, annee, id_cooperative: idCoopQuery } = req.query as any
        if (!id_user || !annee) return Responder(res, HttpStatusCode.NotAcceptable, "Ces paramètres sont requis : id_user, annee.")
        const acces = resoudreAccesMembre(req, parseInt(id_user))
        if (!acces.autorise) return Responder(res, HttpStatusCode.Forbidden, acces.motif_rejet)
        const id_cooperative = acces.id_cooperative || (idCoopQuery ? parseInt(idCoopQuery) : undefined)
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative requis.")

        try {
            Historiquesmembersstocks.belongsTo(Stocks)
            Historiquesmembersstocks.belongsTo(Unites)
            const whereCommun: any = { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: id_cooperative, annee: parseInt(annee) }
            const whereDepenses: any = { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: id_cooperative, annee: parseInt(annee) }
            const whereCredits: any = { id_user: parseInt(id_user), id_cooperative, type_credit: 'member', annee: parseInt(annee) }
            if (campagne) { whereDepenses.campagne = campagne; whereCredits.campagne = campagne }

            const [revenusRows, depensesRows, creditsRows, configRow] = await Promise.all([
                Historiquesmembersstocks.findAll({
                    where: { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: id_cooperative },
                    include: [
                        // Pas de filtre SQL sur la saison du lot : un lot sans saison renseignée
                        // est rattaché par la date de livraison (livraisonDansSaison).
                        { model: Stocks, required: true, attributes: ['id', 'annee', 'campagne'] },
                        { model: Unites, required: false, attributes: ['id', 'unity', 'equival_kgs'] },
                    ],
                }),
                DepensesProduction.findAll({ where: whereDepenses }),
                Credits.findAll({ where: whereCredits }),
                Configs.findOne({ order: [['id', 'DESC']] }),
            ])
            const taux_change = (configRow?.toJSON() as any)?.taux_change

            const livraisons = revenusRows
                .map(r => r.toJSON() as any)
                .filter((l: any) => livraisonDansSaison({
                    date_production: l.date_production, createdAt: l.createdAt,
                    stock_campagne: l.__tbl_ecom_stock?.campagne, stock_annee: l.__tbl_ecom_stock?.annee,
                }, campagne || undefined, parseInt(annee)))
            // Seuls les crédits VALIDÉS pèsent sur le cash flow (voir repartirCreditsSaison).
            const credits = repartirCreditsSaison(creditsRows.map(r => { const c = r.toJSON() as any; return { ...c, montant: montantCreditCdf(c, taux_change) } }))
            const resultat = calculerCashFlowSaison({
                revenus: livraisons,
                depenses: depensesRows.map(d => d.toJSON() as any),
                credits: credits.engages,
            })
            const { engages, ...creditsResume } = credits
            return Responder(res, HttpStatusCode.Ok, {
                campagne: campagne || null,
                annee: parseInt(annee),
                ...resultat,
                nb_depenses: depensesRows.length,
                livraisons: resumerLivraisonsSaison(livraisons.map((l: any) => ({ ...l, equival_kgs: l.__tbl_ecom_unitesmesure?.equival_kgs }))),
                credits: creditsResume,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
