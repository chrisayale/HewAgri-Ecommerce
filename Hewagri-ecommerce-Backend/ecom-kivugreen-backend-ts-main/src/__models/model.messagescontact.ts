import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Messages du formulaire « Nous contacter » de l'e-commerce, gardés même si
 * le courriel de notification échoue - voir controller.contact.ts. Table
 * créée en production par migrate-messages-contact.js.
 */
export interface IMessageContact {
    id?: number
    nom: string
    email: string
    telephone?: string | null
    sujet: string
    message: string
    statut: string
    email_envoye: boolean
    ip?: string | null
}

export interface MessageContact extends Model<IMessageContact>, IMessageContact { }

export const MessagesContact = connect.define<MessageContact>('__tbl_ecom_messages_contact', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nom: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(160), allowNull: false },
    telephone: { type: DataTypes.STRING(20), allowNull: true },
    sujet: { type: DataTypes.STRING(30), allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    statut: { type: DataTypes.STRING(15), allowNull: false, defaultValue: 'nouveau' },
    email_envoye: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    ip: { type: DataTypes.STRING(64), allowNull: true },
}, { paranoid: true, timestamps: true, freezeTableName: true });
