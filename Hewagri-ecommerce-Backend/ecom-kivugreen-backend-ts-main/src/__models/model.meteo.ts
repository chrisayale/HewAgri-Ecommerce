import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/** Réglages de la météo et messages officiels (service.reglagesmeteo.ts). Tables : migrate-meteo-reglages.js. */
const options = { timestamps: true, paranoid: false, freezeTableName: true }

/** Une seule ligne (id 1). Table vide = météo ouverte avec les seuils d'origine. */
export const ReglagesMeteo = connect.define<Model<any, any>>('__tbl_ecom_meteo_reglages', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    seuils: DataTypes.JSON,
    modifie_par: DataTypes.INTEGER,
}, options)

export const MessagesMeteo = connect.define<Model<any, any>>('__tbl_ecom_meteo_messages', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    titre: { type: DataTypes.STRING(120), allowNull: false },
    message: { type: DataTypes.STRING(600), allowNull: false },
    niveau: { type: DataTypes.STRING(12), allowNull: false }, // info | attention | danger
    provinces: DataTypes.JSON, // noms des provinces ; liste vide = tout le pays
    debut: { type: DataTypes.DATE, allowNull: false },
    fin: { type: DataTypes.DATE, allowNull: false },
    arrete: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    modifie_par: DataTypes.INTEGER,
}, options)
