import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IUsers } from '__enums/enum.interfacemodels';
import { v4 as uuidv4 } from 'uuid';
import { now } from '../__helpers/helper.moment';

export interface User extends Model<IUsers>, IUsers { }

export const Users = connect.define<User>('__tbl_ecom_users', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    nom: DataTypes.STRING,
    avatar: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: `assets/as_avatar/defaultavatar.png`
    },
    postnom: DataTypes.STRING,
    prenom: DataTypes.STRING,
    phone: {
        type: DataTypes.STRING,
        unique: true
    },
    email: {
        type: DataTypes.STRING,
        unique: true
    },
    date_naiss: DataTypes.STRING,
    sexe: DataTypes.STRING,
    idprovince: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idterritoire: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idvillage: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    hectare_cultive: {
        type: DataTypes.STRING,
        defaultValue: 0
    },
    isvalidated: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    uuid: {
        type: DataTypes.STRING,
        defaultValue: uuidv4()
    },
    password: DataTypes.STRING,

    // === KYC Extended Fields ===
    // Civil status: celibataire, marie, divorce, veuf
    etat_civil: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Household size
    taille_menage: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 1
    },
    // ID Document type: CNI, Passeport, Permis, Autre
    type_piece_identite: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // ID Document number
    numero_piece_identite: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Mobile Money phone number
    telephone_mobile_money: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Mobile Money operator: M-Pesa, Airtel Money, Orange Money, Afrimoney
    operateur_mobile_money: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Cooperative seniority in years
    anciennete_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    // Total contributions to cooperative
    cotisations_cooperative: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 0
    },
    // Verification status: en_attente, verifie, rejete
    statut_verification: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'en_attente'
    },
    // Verification date
    date_verification: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Verified by (admin user id)
    verifie_par: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // KYC completion percentage
    kyc_completion: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: false,
    timestamps: true,
    indexes: [
        {
            unique: true,
            fields: ['phone', 'email']
        }
    ]
});

// Les associations seront définies dans un fichier d'initialisation séparé
// pour éviter les problèmes de redéfinition dynamique dans les contrôleurs

// Users.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Users` ');
//     })
//     .catch((error: any) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
