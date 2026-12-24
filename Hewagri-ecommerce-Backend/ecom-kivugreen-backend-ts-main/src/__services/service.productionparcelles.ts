import { Parcelles } from '../__models/model.parcelles'
import { Produits } from '../__models/model.produits'
import { Unites } from '../__models/model.unitemesures'
import { ProductionsParcelles } from '../__models/model.productionsparcelles'
import { ParcelleConnue, regrouperProductions } from '../__helpers/helper.productionparcelles'

const uniques = (ids: any[]) => [...new Set(ids.map(Number).filter(Boolean))]

/** Parcelles citées dans un approvisionnement, par identifiant. */
export async function parcellesParId(ids: number[]): Promise<Map<number, ParcelleConnue>> {
    if (!ids.length) return new Map()
    const rows = (await Parcelles.findAll({ where: { id: ids }, attributes: ['id', 'id_user', 'code_parcelle', 'superficie_ha'], raw: true })) as any[]
    return new Map(rows.map((p) => [Number(p.id), p]))
}

/**
 * Ajoute `parcelles` à chaque ligne d'historique. Une panne de cette lecture
 * ne doit pas masquer l'historique : `parcelles` vaut alors null (inconnu).
 */
export async function attacherParcelles(rows: any[]): Promise<any[]> {
    const lignes = rows.map((r) => (typeof r?.toJSON === 'function' ? r.toJSON() : r))
    if (!lignes.length) return lignes
    try {
        const liens = (await ProductionsParcelles.findAll({ where: { id_historique: lignes.map((l) => l.id) }, order: [['id', 'ASC']], raw: true })) as any[]
        const connues = await parcellesParId(uniques(liens.map((l) => l.id_parcelle)))
        const parHistorique = new Map<number, any[]>()
        for (const l of liens) {
            const p = connues.get(Number(l.id_parcelle))
            const liste = parHistorique.get(Number(l.id_historique)) || []
            liste.push({ id_parcelle: l.id_parcelle, code_parcelle: p?.code_parcelle ?? null, qte: Number(l.qte), repartition: l.repartition })
            parHistorique.set(Number(l.id_historique), liste)
        }
        return lignes.map((l) => ({ ...l, parcelles: parHistorique.get(Number(l.id)) || [] }))
    } catch (error) {
        console.error('[productionparcelles.attacherParcelles]', error)
        return lignes.map((l) => ({ ...l, parcelles: null }))
    }
}

/** Productions cumulées de chaque parcelle ; `idCooperative` limite aux livraisons à cette coopérative. */
export async function productionsDesParcelles(ids: any[], idCooperative?: number | null): Promise<Map<number, any[]>> {
    const cibles = uniques(ids)
    if (!cibles.length) return new Map()
    try {
        const where: any = { id_parcelle: cibles }
        if (idCooperative) where.id_cooperative = idCooperative
        const liens = (await ProductionsParcelles.findAll({ where, raw: true })) as any[]
        if (!liens.length) return new Map()
        const [produits, unites] = await Promise.all([
            Produits.findAll({ where: { id: uniques(liens.map((l) => l.id_produit)) } as any, attributes: ['id', 'produit'], raw: true, paranoid: false } as any),
            Unites.findAll({ where: { id: uniques(liens.map((l) => l.id_unite)) } as any, attributes: ['id', 'unity'], raw: true, paranoid: false } as any),
        ])
        return regrouperProductions(liens,
            new Map((produits as any[]).map((p) => [Number(p.id), p.produit])),
            new Map((unites as any[]).map((u) => [Number(u.id), u.unity])))
    } catch (error) {
        console.error('[productionparcelles.productionsDesParcelles]', error)
        return new Map()
    }
}
