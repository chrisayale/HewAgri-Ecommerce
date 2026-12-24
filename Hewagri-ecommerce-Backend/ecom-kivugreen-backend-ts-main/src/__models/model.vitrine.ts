import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Ce que le public voit d'un partenaire sur l'e-commerce (controller.vitrine.ts,
 * migrate-partenaires-vitrine.js). genre + id_source désignent la fiche
 * d'origine : model.banks.ts ou model.partenaires.ts.
 */
export const VitrinePartenaires = connect.define<Model<any, any>>('__tbl_ecom_partenaires_vitrine', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    genre: { type: DataTypes.STRING(12), allowNull: false, unique: 'uniq_source' }, // banque | partenaire
    id_source: { type: DataTypes.INTEGER, allowNull: false, unique: 'uniq_source' },
    en_ligne: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    logo: DataTypes.STRING(160),
    nom_affiche: DataTypes.STRING(120),
    presentation: DataTypes.STRING(600),
    site_web: DataTypes.STRING(300),
    phone_public: DataTypes.STRING(20),
    email_public: DataTypes.STRING(160),
    adresse: DataTypes.STRING(200),
    position: DataTypes.INTEGER,
    modifie_par: DataTypes.INTEGER,
}, { timestamps: true, freezeTableName: true })
