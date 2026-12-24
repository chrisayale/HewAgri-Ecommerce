import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Origine d'une production livrée : quelle parcelle du membre, pour quelle
 * quantité. Une ligne d'approvisionnement (Historiquesmembersstocks = un
 * produit livré) peut venir de plusieurs parcelles, et une parcelle peut
 * donner plusieurs productions et plusieurs produits.
 * Table créée par migrate-productions-parcelles.js (pas de sync en prod).
 */
export interface IProductionParcelle {
    id?: number
    id_historique: number
    id_parcelle: number
    id_produit: number
    id_unite?: number | null
    id_user: number
    id_cooperative: number
    qte: number
    repartition?: 'saisie' | 'estimee'
    campagne?: string | null
    annee?: number | null
    createdAt?: Date
    updatedAt?: Date
}
export interface ProductionParcelle extends Model<IProductionParcelle>, IProductionParcelle { }

export const ProductionsParcelles = connect.define<ProductionParcelle>('__tbl_ecom_productions_parcelles', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_historique: { type: DataTypes.INTEGER, allowNull: false },
    id_parcelle: { type: DataTypes.INTEGER, allowNull: false },
    id_produit: { type: DataTypes.INTEGER, allowNull: false },
    id_unite: { type: DataTypes.INTEGER, allowNull: true },
    id_user: { type: DataTypes.INTEGER, allowNull: false },
    id_cooperative: { type: DataTypes.INTEGER, allowNull: false },
    // Quantité venant de cette parcelle, dans l'unité du produit.
    qte: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    // 'saisie' (indiquée par l'agent) ou 'estimee' (au prorata des surfaces).
    repartition: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'saisie' },
    campagne: { type: DataTypes.STRING, allowNull: true },
    annee: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: false, timestamps: true, freezeTableName: true });
