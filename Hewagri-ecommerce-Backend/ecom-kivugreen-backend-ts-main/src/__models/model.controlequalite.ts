import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IControleQualite } from '../__enums/enum.interfacemodels';

export interface ControleQualite extends Model<IControleQualite>, IControleQualite { }

/**
 * Contrôle qualité/quantité à l'arrivée à l'entrepôt KivuGreen - voir
 * helper.controlequalite.ts et controller.controlequalite.ts. Une ligne
 * par expédition (model.preparationscommande.ts), jamais recalculée après
 * coup (quantite_attendue snapshotée depuis Commandes au moment du contrôle).
 */
export const ControleQualites = connect.define<ControleQualite>('__tbl_ecom_controlequalites', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_preparation: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
    },
    transaction: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    quantite_attendue: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    quantite_recue: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    statut_conformite: {
        type: DataTypes.ENUM('en_attente', 'conforme', 'non_conforme'),
        allowNull: false,
        defaultValue: 'en_attente',
    },
    anomalies: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    penalite_montant: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    statut_paiement: {
        type: DataTypes.ENUM('bloque', 'autorise', 'programme'),
        allowNull: false,
        defaultValue: 'bloque',
    },
    date_paiement_prevue: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    id_validateur: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
}, { paranoid: true, timestamps: true });
