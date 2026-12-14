import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ILivraison } from '../__enums/enum.interfacemodels';

export interface Livraison extends Model<ILivraison>, ILivraison { }

/**
 * Livraison finale au client (entrepôt/proximité/domicile) - voir
 * helper.livraison.ts, controller.livraisons.ts. Distincte de
 * PreparationsCommande (transfert coopérative -> entrepôt KivuGreen,
 * model.preparationscommande.ts). Une ligne par transaction client.
 */
export const Livraisons = connect.define<Livraison>('__tbl_ecom_livraisons', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    transaction: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    mode: {
        type: DataTypes.ENUM('entrepot', 'proximite', 'domicile'),
        allowNull: false,
    },
    prix_livraison: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0,
    },
    currency: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'CDF',
    },
    // Code remis à l'acheteur (SMS/reçu, encodable en QR) - scanné par le
    // livreur pour confirmer la remise, puis redemandé à l'acheteur pour
    // confirmer l'ouverture (garde-fou anti-fraude : évite qu'un tiers
    // confirme une étape sans détenir ce code).
    code_remise: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    statut: {
        type: DataTypes.ENUM('en_attente', 'remise', 'ouverture_confirmee'),
        allowNull: false,
        defaultValue: 'en_attente',
    },
    date_remise: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    date_ouverture: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    anomalie_ouverture: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    adresse_livraison: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    id_transporteur: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
}, { paranoid: true, timestamps: true });
