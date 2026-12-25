import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/** Assistant WhatsApp (service.assistant.ts, migrate-assistant.js). Les échanges ne sont pas conservés. */
const options = { timestamps: true, freezeTableName: true }

export const ConversationsAssistant = connect.define<Model<any, any>>('__tbl_ecom_assistant_conversations', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    telephone: { type: DataTypes.STRING(20), allowNull: false, unique: true }, // chiffres seuls, format international
    nom: DataTypes.STRING(80),
    contexte: DataTypes.JSON, // dernière étape : liste affichée, choix attendus
    muet: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // la personne a écrit « stop »
    pause_jusqua: DataTypes.DATE, // une personne de l'équipe tient la conversation
    attend_humain_depuis: DataTypes.DATE,
    demande: DataTypes.STRING(500), // ce que la personne a écrit pour l'équipe, effacé une fois traité
    jour: DataTypes.DATEONLY,
    messages_jour: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    photos_jour: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    questions_jour: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, options)

/** Une seule ligne (id 1). Sans elle, l'assistant est éteint. */
export const ReglagesAssistant = connect.define<Model<any, any>>('__tbl_ecom_assistant_reglages', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    modifie_par: DataTypes.INTEGER,
}, options)
