import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IHasmember, IHasrole, IRoles, IUsers } from '__enums/enum.interfacemodels';
import { Users } from './model.users';
import dotenv from 'dotenv';
import { now } from '../__helpers/helper.moment';
import { Cooperatives } from './model.cooperatives';

dotenv.config()

const { APP_ESCAPESTRING } = process.env

export interface Hasmember extends Model<IHasmember>, IHasmember { }

export const Hasmembers = connect.define<Hasmember>('__tbl_ecom_hasmembers', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    is_payed: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    carte: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
        // defaultValue removed - will be generated in code to avoid duplicate key issues during sync
    },
    date_expiration: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: APP_ESCAPESTRING
    },
    date_expiration_unix: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: APP_ESCAPESTRING
    },
    TblEcomUserId: {
        type: DataTypes.INTEGER,
        references: {
            model: Users,
            key: 'id'
        }
    },
    TblEcomCooperativeId: {
        type: DataTypes.INTEGER,
        references: {
            model: Cooperatives,
            key: 'id'
        }
    },
    // Multi-appartenance : une seule ligne par membre a est_principale=true
    // (sa coopérative principale, fixée à la première inscription - voir
    // controller.users.ts register()) ; toutes les autres adhésions du même
    // membre à d'autres coopératives (rattachement via QR - voir
    // controller.members.ts attacher()) ont est_principale=false. Jamais
    // utilisé pour filtrer les comptages/agrégats d'une coopérative : TOUT
    // membre ayant une ligne Hasmembers pour une coopérative (principale ou
    // non) compte pour cette coopérative (voir Cooperatives.belongsToMany).
    est_principale: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    },
    date_adhesion: {
        type: DataTypes.DATE,
        allowNull: true
    },
    statut: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'actif'
    },
    // Carte PVC physique (achat payant, distinct de `carte` qui est juste
    // l'identifiant QR généré gratuitement à l'enrôlement - voir
    // helper.cartemembre.ts). Validité 1 an : date_expiration_carte =
    // date_achat_carte + 1 an, fixée au moment où le paiement FlexPay est
    // confirmé (controller.cartesmembres.ts verifierPaiementCarte()).
    date_achat_carte: {
        type: DataTypes.DATE,
        allowNull: true
    },
    date_expiration_carte: {
        type: DataTypes.DATE,
        allowNull: true
    },
    statut_paiement_carte: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'non_commandee' // non_commandee | en_attente | payee | echouee
    },
    reference_paiement_carte: {
        type: DataTypes.STRING,
        allowNull: true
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
            fields: ['TblEcomCooperativeId', 'TblEcomUserId']
        }
    ]
});

// Hasmembers.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Hasmembers` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
