import { Request, Response } from 'express'
import { log } from 'console'
import { Op, Transaction } from 'sequelize'
import { connect } from '../__databases/connecte'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { consommerStockLots } from '../__helpers/helper.stockexit'
import { prixPropose, syntheseVentes, validerVente } from '../__helpers/helper.ventedirecte'
import { Services } from '../__services/serives.all'
import { Configs } from '../__models/model.configs'
import { Cooperatives } from '../__models/model.cooperatives'
import { Hasproducts } from '../__models/model.hasproducts'
import { Historiquesmembersstocks } from '../__models/model.histories'
import { Produits } from '../__models/model.produits'
import { Unites } from '../__models/model.unitemesures'
import { VentesDirectes, VentesDirectesLignes } from '../__models/model.ventesdirectes'

/** Refus prévu, montré tel quel au vendeur ; annule la transaction en cours. */
class Refus extends Error { }

/**
 * Transaction rejouée EN ENTIER si la base la choisit comme victime d'un
 * blocage (1213), par exemple face à une commande en ligne sur le même stock.
 * Le réessai automatique de Sequelize ne rejoue que la dernière requête, sur
 * une transaction déjà annulée : il masque l'erreur, d'où les deux tests.
 */
const enTransaction = async (action: (transaction: Transaction) => Promise<void>) => {
    for (let essai = 1; ; essai++) {
        try { return await connect.transaction(action) } catch (error: any) {
            const blocage = error?.original?.errno === 1213 || /^rollback has been called on this transaction/.test(error?.message || '')
            if (!blocage || essai >= 4) throw error
            await new Promise((ok) => setTimeout(ok, essai * 150))
        }
    }
}

const liste = (v: any): any[] => {
    if (Array.isArray(v)) return v
    try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return [] }
}
const comptesDe = async (id_cooperative: number) => {
    const coop = await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'mobile_money'] })
    return liste((coop?.toJSON() as any)?.mobile_money).filter((c) => c?.numero)
        .map((c) => ({ operateur: c.operateur, numero: String(c.numero), nom_compte: c.nom_compte }))
}
const tauxChange = async () => Number(((await Configs.findOne({ order: [['id', 'DESC']] }))?.toJSON() as any)?.taux_change) || null
const uniteDe = (produit: any, unite: any) => (produit?.id_emballage ? produit.unite_mesure : unite?.unity) || produit?.unite_mesure || 'unité'
const enNombres = (o: any, champs: string[]) => champs.reduce((r, c) => ({ ...r, [c]: r[c] === null || r[c] === undefined ? null : Number(r[c]) }), o)
const venteJson = (v: any) => enNombres(v, ['total', 'taux_change', 'montant_recu', 'monnaie_rendue'])
const ligneJson = (l: any) => enNombres(l, ['prix_unitaire', 'total'])

const lireVente = async (where: any) => {
    const vente = await VentesDirectes.findOne({ where, raw: true }) as any
    if (!vente) return null
    const lignes = await VentesDirectesLignes.findAll({ where: { id_vente: vente.id }, attributes: { exclude: ['lots'] }, order: [['id', 'ASC']], raw: true }) as any[]
    return { ...venteJson(vente), lignes: lignes.map(ligneJson) }
}
const auditer = (action: string, id_entite: number, currentuser: any, avant: any, apres: any, justification?: string) => {
    Services.enregistrerAudit({
        entite: 'VenteDirecte', id_entite, action, acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
        avant, apres, justification, contexte: 'ventesdirectes',
    }).catch(() => { })
}

export const __controllerVentesDirectes = {
    /** Ce que la caisse peut vendre : produits en stock, prix proposé, comptes Mobile Money, taux. */
    catalogue: async (req: Request, res: Response) => {
        const id_cooperative = Number(req.params.id_cooperative)
        try {
            const [stock, comptes, taux_change, ventes] = await Promise.all([
                Hasproducts.findAll({ where: { TblEcomCooperativeId: id_cooperative, qte: { [Op.gt]: 0 } } as any, raw: true }) as any,
                comptesDe(id_cooperative), tauxChange(),
                VentesDirectes.findAll({ where: { id_cooperative, statut: 'validee' }, attributes: ['id', 'currency'], order: [['id', 'DESC']], limit: 200, raw: true }) as any,
            ])
            const devise = new Map((ventes as any[]).map((v) => [v.id, v.currency]))
            const ids = (stock as any[]).map((s) => s.TblEcomProduitId)
            const [produits, unites, lignes] = await Promise.all([
                Produits.findAll({ where: { id: ids }, attributes: ['id', 'produit', 'image', 'id_emballage', 'unite_mesure'], raw: true }) as any,
                Unites.findAll({ where: { id: [...new Set((stock as any[]).map((s) => s.TblEcomUnitesmesureId).filter(Boolean))] } as any, attributes: ['id', 'unity'], raw: true }) as any,
                devise.size ? VentesDirectesLignes.findAll({ where: { id_vente: [...devise.keys()], id_produit: ids }, attributes: ['id_vente', 'id_produit', 'prix_unitaire'], order: [['id', 'ASC']], raw: true }) as any : [],
            ])
            const parId = (l: any[]) => new Map(l.map((x) => [x.id, x]))
            const p = parId(produits), u = parId(unites)
            const dernier = new Map((lignes as any[]).map((l) => [l.id_produit, { prix: Number(l.prix_unitaire), currency: String(devise.get(l.id_vente)) }]))
            const rows = (stock as any[]).filter((s) => p.has(s.TblEcomProduitId)).map((s) => {
                const produit = p.get(s.TblEcomProduitId), cout = Number(s.cout_approvisionnement ?? s.prix_unitaire) || null
                return {
                    id_produit: produit.id, produit: produit.produit, image: produit.image, unite: uniteDe(produit, u.get(s.TblEcomUnitesmesureId)),
                    qte: Number(s.qte), qte_en_ligne: s.est_en_ligne ? Number(s.qte_en_ligne) || 0 : 0, qte_critique: Number(s.qte_critique) || 0,
                    cout_unitaire: cout, currency_cout: s.currency || 'CDF',
                    propose: prixPropose({ est_en_ligne: !!s.est_en_ligne, prix_en_ligne: s.prix_plus_commission, currency: s.currency, dernier: dernier.get(produit.id), cout }),
                }
            }).sort((a, b) => String(a.produit).localeCompare(String(b.produit), 'fr'))
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows, comptes, taux_change })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Les produits à vendre ne peuvent pas être chargés.')
        }
    },

    /** Enregistre la vente et sort le stock (agrégé + lots FIFO/FEFO) dans une seule transaction. */
    creer: async (req: Request, res: Response) => {
        const id_cooperative = Number(req.params.id_cooperative)
        const { currentuser } = req as any
        try {
            const controle = validerVente(req.body, await comptesDe(id_cooperative))
            if ('erreur' in controle) return Responder(res, HttpStatusCode.NotAcceptable, controle.erreur)
            const { lignes, ...entete } = controle.vente
            const cle = { id_cooperative, cle_client: entete.cle_client }

            const existante = await lireVente(cle)
            if (existante) return Responder(res, HttpStatusCode.Ok, { ...existante, deja_enregistree: true })

            const ids = lignes.map((l) => l.id_produit)
            const [produits, taux_change] = await Promise.all([
                Produits.findAll({ where: { id: ids }, attributes: ['id', 'produit', 'id_emballage', 'unite_mesure'], raw: true }) as any,
                tauxChange(),
            ])
            const parId = new Map((produits as any[]).map((p) => [p.id, p]))
            const unites = new Map((await Unites.findAll({ attributes: ['id', 'unity'], raw: true }) as any[]).map((u) => [u.id, u]))

            let id_vente = 0
            try {
                await enTransaction(async (transaction) => {
                    // Le verrou vient en premier : deux caisses qui vendent le même produit passent l'une après l'autre.
                    const stock = await Hasproducts.findAll({ where: { TblEcomCooperativeId: id_cooperative, TblEcomProduitId: ids } as any, order: [['id', 'ASC']], lock: transaction.LOCK.UPDATE, transaction })
                    const parProduit = new Map(stock.map((s) => [(s.toJSON() as any).TblEcomProduitId, s.toJSON() as any]))
                    for (const l of lignes) {
                        const s = parProduit.get(l.id_produit), nom = parId.get(l.id_produit)?.produit || 'Ce produit'
                        if (!s) throw new Refus(`${nom} n'est pas dans votre stock.`)
                        if (Number(s.qte) < l.qte) throw new Refus(`${nom} : il reste ${Number(s.qte)} en stock, vous en vendez ${l.qte}.`)
                    }
                    if (entete.numero_transaction) {
                        const doublon = await VentesDirectes.findOne({ where: { id_cooperative, numero_transaction: entete.numero_transaction, statut: 'validee' }, transaction, raw: true }) as any
                        if (doublon) throw new Refus(`Ce numéro de transaction a déjà servi pour la vente ${doublon.reference}.`)
                    }
                    const vente = await VentesDirectes.create({ ...entete, id_cooperative, id_vendeur: currentuser?.__id ?? null, taux_change, statut: 'validee' }, { transaction })
                    id_vente = Number(vente.get('id'))
                    await vente.update({ reference: `VD-${String(id_vente).padStart(6, '0')}` }, { transaction })
                    for (const l of lignes) {
                        const s = parProduit.get(l.id_produit), produit = parId.get(l.id_produit), reste = Number(s.qte) - l.qte
                        // La boutique en ligne ne doit jamais proposer plus que ce qui reste en magasin.
                        await Hasproducts.update({ qte: reste, qte_en_ligne: Math.min(Number(s.qte_en_ligne) || 0, reste) }, { where: { id: s.id }, transaction })
                        const { allocations } = await consommerStockLots({ id_produit: l.id_produit, id_cooperative, quantite: l.qte, transaction })
                        await VentesDirectesLignes.create({
                            ...l, id_vente, id_cooperative, produit: produit?.produit || `Produit #${l.id_produit}`, unite: uniteDe(produit, unites.get(s.TblEcomUnitesmesureId)),
                            lots: allocations.map(({ lot, qte_allouee }) => ({ id_historique: Number(lot.id), id_membre: (lot as any).id_membre ?? null, qte: qte_allouee })),
                        }, { transaction })
                    }
                })
            } catch (error: any) {
                if (error instanceof Refus) return Responder(res, HttpStatusCode.Conflict, error.message)
                // Deux envois simultanés de la même vente : le second renvoie la première.
                const deja = error?.name === 'SequelizeUniqueConstraintError' ? await lireVente(cle) : null
                if (deja) return Responder(res, HttpStatusCode.Ok, { ...deja, deja_enregistree: true })
                throw error
            }
            const vente = await lireVente({ id: id_vente })
            auditer('creation', id_vente, currentuser, null, vente)
            return Responder(res, HttpStatusCode.Ok, vente)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "La vente n'a pas pu être enregistrée.")
        }
    },

    /** Journal de caisse sur une période (du / au en ISO ; par défaut, les dernières 24 heures). */
    journal: async (req: Request, res: Response) => {
        const id_cooperative = Number(req.params.id_cooperative)
        const date = (v: any, defaut: number) => { const d = new Date(String(v ?? '')); return isNaN(d.getTime()) ? new Date(defaut) : d }
        const du = date(req.query.du, Date.now() - 86400000), au = date(req.query.au, Date.now() + 60000)
        try {
            const ventes = (await VentesDirectes.findAll({ where: { id_cooperative, createdAt: { [Op.between]: [du, au] } } as any, order: [['id', 'DESC']], raw: true }) as any[]).map(venteJson)
            const lignes = ventes.length ? (await VentesDirectesLignes.findAll({ where: { id_vente: ventes.map((v) => v.id) }, attributes: { exclude: ['lots'] }, order: [['id', 'ASC']], raw: true }) as any[]).map(ligneJson) : []
            const parVente = new Map<number, any[]>()
            for (const l of lignes) parVente.set(l.id_vente, [...(parVente.get(l.id_vente) || []), l])
            return Responder(res, HttpStatusCode.Ok, {
                du, au, ...syntheseVentes(ventes, lignes),
                count: ventes.length, rows: ventes.slice(0, 300).map((v) => ({ ...v, lignes: parVente.get(v.id) || [] })),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Le journal des ventes ne peut pas être chargé.')
        }
    },

    /** Annule une vente : rien n'est effacé, le stock et les lots exacts sont remis. */
    annuler: async (req: Request, res: Response) => {
        const id_cooperative = Number(req.params.id_cooperative), id = Number(req.params.id_vente)
        const { currentuser } = req as any
        const motif = String(req.body?.motif ?? '').trim().slice(0, 255)
        if (motif.length < 3) return Responder(res, HttpStatusCode.NotAcceptable, "Indiquez le motif de l'annulation.")
        try {
            const avant = await lireVente({ id: id || 0, id_cooperative })
            if (!avant) return Responder(res, HttpStatusCode.NotFound, 'Vente introuvable.')
            await enTransaction(async (transaction) => {
                const vente = await VentesDirectes.findOne({ where: { id, id_cooperative }, lock: transaction.LOCK.UPDATE, transaction })
                if (!vente || vente.get('statut') !== 'validee') throw new Refus('Cette vente est déjà annulée.')
                const lignes = await VentesDirectesLignes.findAll({ where: { id_vente: id }, transaction, raw: true }) as any[]
                // Même ordre de verrouillage que la vente (id du stock croissant).
                const stock = await Hasproducts.findAll({ where: { TblEcomCooperativeId: id_cooperative, TblEcomProduitId: lignes.map((l) => l.id_produit) } as any, order: [['id', 'ASC']], lock: transaction.LOCK.UPDATE, transaction })
                for (const s of stock) {
                    const l = lignes.find((x) => x.id_produit === (s.toJSON() as any).TblEcomProduitId)
                    await Hasproducts.increment('qte', { by: Number(l.qte), where: { id: (s.toJSON() as any).id }, transaction })
                }
                for (const lot of lignes.flatMap((l) => liste(l.lots))) await Historiquesmembersstocks.increment('qte_restante', { by: Number(lot.qte), where: { id: lot.id_historique }, transaction })
                await vente.update({ statut: 'annulee', motif_annulation: motif, annulee_par: currentuser?.__id ?? null, annulee_le: new Date() }, { transaction })
            })
            const apres = await lireVente({ id })
            auditer('annulation', id, currentuser, avant, apres, motif)
            return Responder(res, HttpStatusCode.Ok, apres)
        } catch (error) {
            if (error instanceof Refus) return Responder(res, HttpStatusCode.Conflict, error.message)
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "La vente n'a pas pu être annulée.")
        }
    },
}
