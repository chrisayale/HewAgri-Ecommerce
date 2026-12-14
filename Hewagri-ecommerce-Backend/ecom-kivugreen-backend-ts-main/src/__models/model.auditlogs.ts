import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IAuditLog } from '../__enums/enum.interfacemodels';

export interface AuditLog extends Model<IAuditLog>, IAuditLog { }

/**
 * Journal d'audit (traçabilité/antifraude) - voir helper.auditlog.ts et
 * Services.enregistrerAudit(), appelé sur les modifications sensibles
 * (commandes, transferts, QC/pénalités, rétributions/paiements, crédits,
 * devises/tarifs, statuts de livraison). Écrit une fois, jamais modifié ni
 * supprimé par l'application - aucun endpoint update/delete.
 */
export const AuditLogs = connect.define<AuditLog>('__tbl_ecom_auditlogs', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    entite: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    id_entite: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    action: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    acteur_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    role_acteur: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    valeurs_avant: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    valeurs_apres: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    justification: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    contexte: {
        type: DataTypes.STRING,
        allowNull: true,
    },
}, { paranoid: false, timestamps: true, updatedAt: false });
