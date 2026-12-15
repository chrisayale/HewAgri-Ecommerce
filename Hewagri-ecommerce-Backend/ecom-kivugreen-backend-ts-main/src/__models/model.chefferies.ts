import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

export interface Chefferie extends Model<IChefferie>, IChefferie { }

export interface IChefferie {
    id?: number;
    idterritoire: number;
    chefferie_secteur: string;
    type: 'chefferie' | 'secteur';
    latitude?: number;
    longitude?: number;
    createdAt?: Date | string;
    updatedAt?: Date | string;
}

export const Chefferies = connect.define<Chefferie>('__tbl_ecom_chefferies', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    idterritoire: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: '__tbl_ecom_territoires',
            key: 'id'
        }
    },
    chefferie_secteur: {
        type: DataTypes.STRING(255),
        allowNull: false,
    },
    type: {
        type: DataTypes.ENUM('chefferie', 'secteur'),
        allowNull: false,
        defaultValue: 'chefferie',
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
    { fields: ['idterritoire'] },
    { fields: ['chefferie_secteur'] },
] });
