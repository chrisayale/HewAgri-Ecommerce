import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ISmsLog } from '../__enums/enum.interfacemodels';

export interface SmsLog extends Model<ISmsLog>, ISmsLog { }

/**
 * Journalisation centralisée de tout envoi/tentative SMS (OTP/PIN, jour/
 * heure de paiement coopérative, notification acheteur retrait/livraison,
 * etc.) - écrite une seule fois, au niveau de Services.onSendSMS(), jamais
 * par chaque appelant individuellement (voir serives.all.ts).
 */
export const SmsLogs = connect.define<SmsLog>('__tbl_ecom_smslogs', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    telephone: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    contenu: {
        type: DataTypes.TEXT,
        allowNull: false,
    },
    contexte: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    statut_envoi: {
        type: DataTypes.ENUM('succes', 'echec'),
        allowNull: false,
    },
    code_erreur: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    reference_liee: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // 'sms' ou 'whatsapp' : une même notification peut donner deux lignes
    // (WhatsApp puis SMS de secours, ou les deux) - voir Services.onSendSMS.
    canal: {
        type: DataTypes.STRING(10),
        allowNull: true,
        defaultValue: 'sms',
    },
}, { paranoid: false, timestamps: true, updatedAt: false });
