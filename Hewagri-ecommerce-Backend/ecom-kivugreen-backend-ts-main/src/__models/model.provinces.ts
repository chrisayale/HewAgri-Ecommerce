import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IProvinces, IRoles, IUsers } from '__enums/enum.interfacemodels';

export interface Province extends Model<IProvinces>, IProvinces { }

export const Provinces = connect.define<Province>('__tbl_ecom_provinces', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    idpays: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: '__tbl_ecom_pays',
            key: 'id'
        }
    },
    province: DataTypes.STRING,
    code: {
        type: DataTypes.STRING(50),
        allowNull: true,
    },
    latitude: {
        type: DataTypes.DECIMAL(10, 8),
        allowNull: true,
    },
    longitude: {
        type: DataTypes.DECIMAL(11, 8),
        allowNull: true,
    },
    createdon: DataTypes.STRING,
    status: DataTypes.INTEGER,

}, { paranoid: true, timestamps: true, freezeTableName: true, indexes: [
    { fields: ['idpays'] },
    { fields: ['province'] },
] });

// Provinces.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Provinces` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
