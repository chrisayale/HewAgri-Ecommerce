import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IProvinces, IRoles, ITerritoires, IUsers, IVillages } from '__enums/enum.interfacemodels';

export interface Village extends Model<IVillages>, IVillages { }

export const Villages = connect.define<Village>('__tbl_ecom_villages', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    idgroupement: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: '__tbl_ecom_groupements',
            key: 'id'
        }
    },
    idterritoire: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: '__tbl_ecom_territoires',
            key: 'id'
        }
    },
    idprovince: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: '__tbl_ecom_provinces',
            key: 'id'
        }
    },
    village: DataTypes.STRING,
    type_localite: {
        type: DataTypes.ENUM('village', 'ville', 'quartier'),
        allowNull: true,
        defaultValue: 'village',
    },
    zone_de_sante: DataTypes.STRING,
    aire_de_sante: DataTypes.STRING,
    latitude: {
        type: DataTypes.DECIMAL(10, 8),
        allowNull: true,
    },
    longitude: {
        type: DataTypes.DECIMAL(11, 8),
        allowNull: true,
    },
    groupement: DataTypes.STRING,
    provincecode: DataTypes.STRING

}, { paranoid: true, timestamps: true, freezeTableName: true, indexes: [
    { fields: ['idgroupement'] },
    { fields: ['idterritoire'] },
    { fields: ['idprovince'] },
    { fields: ['village'] },
    { fields: ['zone_de_sante'] },
] });

// Villages.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Villages` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
