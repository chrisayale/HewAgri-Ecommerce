import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

export interface Pays extends Model<IPays>, IPays { }

export interface IPays {
    id?: number;
    code: string;
    nom: string;
    code_iso2?: string;
    code_iso3?: string;
    createdAt?: Date | string;
    updatedAt?: Date | string;
}

export const Pays = connect.define<Pays>('__tbl_ecom_pays', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    code: {
        type: DataTypes.STRING(10),
        allowNull: false,
        unique: true,
    },
    nom: {
        type: DataTypes.STRING(255),
        allowNull: false,
    },
    code_iso2: {
        type: DataTypes.STRING(2),
        allowNull: true,
    },
    code_iso3: {
        type: DataTypes.STRING(3),
        allowNull: true,
    },
}, { paranoid: true, timestamps: true, freezeTableName: true });

// Pays.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Created done `table Pays` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
