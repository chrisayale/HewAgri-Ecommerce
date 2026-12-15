import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

export interface Groupement extends Model<IGroupement>, IGroupement { }

export interface IGroupement {
    id?: number;
    idchefferie: number;
    groupement: string;
    latitude?: number;
    longitude?: number;
    createdAt?: Date | string;
    updatedAt?: Date | string;
}

export const Groupements = connect.define<Groupement>('__tbl_ecom_groupements', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    idchefferie: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: '__tbl_ecom_chefferies',
            key: 'id'
        }
    },
    groupement: {
        type: DataTypes.STRING(255),
        allowNull: false,
    },
    latitude: {
        type: DataTypes.DECIMAL(10, 8),
        allowNull: true,
    },
    longitude: {
        type: DataTypes.DECIMAL(11, 8),
        allowNull: true,
    },
}, { paranoid: true, timestamps: true, freezeTableName: true, indexes: [
    { fields: ['idchefferie'] },
    { fields: ['groupement'] },
] });
