/** Détail des chiffres d'une coopérative, pour l'administration seulement (jamais transmis aux banques). Calculs : helper.vueensemble.ts. */
import { Request, Response } from 'express'
import { Op } from 'sequelize'
import { log } from 'console'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { vueEnsemble } from '../__helpers/helper.vueensemble'
import { Commandes } from '../__models/model.commandes'
import { Configs } from '../__models/model.configs'
import { Credits } from '../__models/model.credits'
import { Hasproducts } from '../__models/model.hasproducts'
import { Historiquesmembersstocks } from '../__models/model.histories'
import { Produits } from '../__models/model.produits'
import { Unites } from '../__models/model.unitemesures'
import { ventesDirectesValidees } from '../__services/service.encaissements'

const lireDate = (v: any) => { if (!v) return null; const d = new Date(String(v)); return isNaN(d.getTime()) ? undefined : d }

export const vueEnsembleCooperative = async (req: Request, res: Response) => {
    const id = Number(req.params.idcooperative), debut = lireDate(req.query.date_debut), fin = lireDate(req.query.date_fin)
    if (!Number.isInteger(id) || id <= 0 || debut === undefined || fin === undefined) return Responder(res, HttpStatusCode.NotAcceptable, 'Coopérative ou période invalide.')
    try {
        const periode: any = debut || fin ? { createdAt: { ...(debut ? { [Op.gte]: debut } : {}), ...(fin ? { [Op.lte]: fin } : {}) } } : {}
        const [commandes, ventes, lots, stocks, credits, config]: any[] = await Promise.all([
            Commandes.findAll({ where: { id_cooperative: id, ...periode }, attributes: ['state', 'prix_total', 'currency', 'montant_commission_cooperative', 'montant_net_producteur', 'createdAt'], raw: true }),
            ventesDirectesValidees(id, periode),
            Historiquesmembersstocks.findAll({ where: { TblEcomCooperativeId: id, ...periode }, attributes: ['qte', 'prix_unitaire', 'currency', 'montant_cdf', 'TblEcomUserId', 'TblEcomProduitId', 'TblEcomUnitesmesureId', 'createdAt'], raw: true }),
            Hasproducts.findAll({ where: { TblEcomCooperativeId: id }, attributes: ['qte', 'qte_critique', 'est_en_ligne', 'qte_en_ligne', 'TblEcomProduitId', 'TblEcomUnitesmesureId'], raw: true }),
            Credits.findAll({ where: { id_cooperative: id, ...periode }, attributes: ['type_credit', 'status', 'statut_remboursement', 'montant', 'currency'], raw: true }),
            Configs.findOne({ order: [['id', 'DESC']], raw: true }),
        ])
        const ids = (champ: string) => Array.from(new Set([...lots, ...stocks].map((x: any) => x[champ]).filter(Boolean)))
        const [produits, unites]: any[] = await Promise.all([
            Produits.findAll({ where: { id: ids('TblEcomProduitId') } as any, attributes: ['id', 'produit'], raw: true }),
            Unites.findAll({ where: { id: ids('TblEcomUnitesmesureId') } as any, attributes: ['id', 'unity'], raw: true }),
        ])
        return Responder(res, HttpStatusCode.Ok, vueEnsemble({ commandes, ventes, lots, stocks, credits, produits, unites, taux_change: config?.taux_change, debut, fin }))
    } catch (error: any) {
        log("Vue d'ensemble coopérative", error?.message)
        return Responder(res, HttpStatusCode.InternalServerError, 'Le détail de cette coopérative ne peut pas être chargé.')
    }
}
