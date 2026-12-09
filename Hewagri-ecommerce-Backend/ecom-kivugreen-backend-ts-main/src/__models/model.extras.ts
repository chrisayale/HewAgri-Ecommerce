import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IExtras, IRoles, IUsers } from '__enums/enum.interfacemodels';
import dotenv from 'dotenv';

dotenv.config()

const { APP_ESCAPESTRING } = process.env

export interface Extra extends Model<IExtras>, IExtras { }

export const Extras = connect.define<Extra>('__tbl_ecom_extras', { // as carte membre
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true
    },
    // Member card fields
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
    id_user: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true
    },
    verification: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: APP_ESCAPESTRING
    },
    lastlogin: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: APP_ESCAPESTRING
    },

    // === KYC Document Fields ===
    // Photo/avatar path (can be different from user avatar - this is KYC photo)
    photo_kyc: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Identity document scan (recto)
    piece_identite_recto: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Identity document scan (verso)
    piece_identite_verso: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Identity card photo (optional - separate from recto/verso scans)
    photo_carte_identite: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Selfie with ID document
    selfie_avec_piece: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Proof of address
    justificatif_domicile: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Document verification status
    documents_verifies: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    // Document verification date
    date_verification_documents: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Document verified by
    verifie_documents_par: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Notes on KYC
    notes_kyc: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
}, { paranoid: true, timestamps: true });

// Extras.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Extras` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
