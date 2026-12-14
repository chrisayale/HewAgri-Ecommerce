import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IRetribution } from '../__enums/enum.interfacemodels';

export interface Retribution extends Model<IRetribution>, IRetribution { }

/**
 * Caisse de rétribution membre : Coopérative -> Producteur/Agriculteur (voir
 * controller.retributions.ts, helper.retributionmembre.ts) - règle le
 * `montant_net_producteur` snapshoté sur Historiquesmembersstocks à chaque
 * livraison. Distinct de model.reversements.ts (KivuGreen -> Coopérative).
 */
export const Retributions = connect.define<Retribution>('__tbl_ecom_retributions', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_membre: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    reference: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    montant: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    currency: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'CDF',
    },
    mode: {
        type: DataTypes.ENUM('cash', 'mobile_money'),
        allowNull: false,
    },
    statut: {
        type: DataTypes.ENUM('en_attente', 'reussi', 'echoue'),
        allowNull: false,
        defaultValue: 'en_attente',
    },
    telephone_destinataire: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Unique (comme pour les reversements) mais nullable : non utilisé en
    // mode cash.
    numero_transaction: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
    },
    capture_ecran_url: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    piece_jointe_recu_url: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    est_retrait_tiers: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
    },
    nom_mandataire: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    photo_mandataire_url: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    image_procuration_url: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    motif_echec: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
}, { paranoid: true, timestamps: true });
