import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

export interface ICommandeLot {
    id?: number
    id_commande: number
    transaction?: string | null
    id_historique: number
    id_membre: number
    id_cooperative: number
    id_produit: number
    qte: number
    createdAt?: Date
}

export interface CommandeLot extends Model<ICommandeLot>, ICommandeLot { }

/**
 * Traçabilité vente -> producteur : une ligne par lot (Historiquesmembersstocks)
 * consommé par une ligne de commande (Commandes), écrite au moment de la
 * sortie de stock FIFO/FEFO (helper.stockexit.ts consommerStockLots).
 * Permet d'attribuer à chaque agriculteur la part exacte des ventes issue de
 * SES livraisons (helper.ventesmembre.ts). Les montants ne sont pas recopiés :
 * ils sont recalculés au prorata de `qte` à partir de la ligne Commandes.
 */
export const CommandesLots = connect.define<CommandeLot>('__tbl_ecom_commandeslots', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: true },
    id_commande: { type: DataTypes.INTEGER, allowNull: false },
    transaction: { type: DataTypes.STRING, allowNull: true },
    id_historique: { type: DataTypes.INTEGER, allowNull: false },
    id_membre: { type: DataTypes.INTEGER, allowNull: false },
    id_cooperative: { type: DataTypes.INTEGER, allowNull: false },
    id_produit: { type: DataTypes.INTEGER, allowNull: false },
    qte: { type: DataTypes.FLOAT, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: true, defaultValue: DataTypes.NOW },
}, { paranoid: false, timestamps: true });
