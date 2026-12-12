import { Op } from 'sequelize'
import { Produits } from '../__models/model.produits'
import { Historiquesmembersstocks } from '../__models/model.histories'
import { Stocks } from '../__models/model.stocks'
import { allouerStock, LotStock } from './helper.stockallocation'

/**
 * Sortie de stock réelle (appelée depuis Services.placecommande - unique
 * point de consommation du stock dans tout le code) : applique la méthode
 * de gestion de stock du produit (FIFO/FEFO, voir model.produits.ts
 * methode_gestion_stock) sur les lots d'entrée de ce produit pour cette
 * coopérative (lignes Historiquesmembersstocks, qui portent chacune sa
 * propre date d'entrée et, via leur Stocks, leur date d'expiration), et
 * décrémente leur qte_restante en conséquence. Tri/allocation délégués aux
 * fonctions pures de helper.stockallocation.ts.
 */
export async function consommerStockLots({ id_produit, id_cooperative, quantite, transaction }: { id_produit: number, id_cooperative: number, quantite: number, transaction: any }) {
    const produit = await Produits.findOne({ attributes: ['id', 'methode_gestion_stock'], where: { id: id_produit }, transaction })
    const { methode_gestion_stock } = (produit?.toJSON() as any) || {}
    const methode: 'FIFO' | 'FEFO' = methode_gestion_stock === 'FEFO' ? 'FEFO' : 'FIFO'

    Historiquesmembersstocks.belongsTo(Stocks)

    const lots = await Historiquesmembersstocks.findAll({
        where: {
            TblEcomProduitId: id_produit,
            TblEcomCooperativeId: id_cooperative,
            qte_restante: { [Op.gt]: 0 }
        },
        include: [{ model: Stocks, required: false, attributes: ['id', 'date_expiration'] }],
        transaction
    })

    const lotsPourTri: LotStock[] = lots.map(l => {
        const { id, qte_restante, date_production, __tbl_ecom_stock } = l.toJSON() as any
        return { id, qte: qte_restante, date_entree: date_production, date_expiration: __tbl_ecom_stock?.date_expiration }
    })

    const { allocations, reste } = allouerStock(lotsPourTri, quantite, methode)

    for (const { lot, qte_allouee } of allocations) {
        await Historiquesmembersstocks.decrement('qte_restante', { by: qte_allouee, where: { id: lot.id }, transaction })
    }

    return { methode, allocations, reste }
}
