import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IFraisTransfert } from '../__enums/enum.interfacemodels';

export interface FraisTransfert extends Model<IFraisTransfert>, IFraisTransfert { }

/**
 * Frais de transfert coopérative -> entrepôt KivuGreen, PAR coopérative ET
 * PAR produit (selon l'unité de mesure principale du produit, voir
 * Produits.unite_mesure) - voir helper.fraistransfert.ts et
 * controller.fraistransfert.ts. Absence de ligne = non configuré (alerte
 * côté Admin), jamais une valeur par défaut implicite.
 */
export const FraisTransferts = connect.define<FraisTransfert>('__tbl_ecom_fraistransferts', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    id_produit: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    montant_cdf: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0,
    },
    createdby: DataTypes.INTEGER,
}, {
    paranoid: true,
    timestamps: true,
    indexes: [
        { unique: true, fields: ['id_cooperative', 'id_produit'] }
    ]
});
