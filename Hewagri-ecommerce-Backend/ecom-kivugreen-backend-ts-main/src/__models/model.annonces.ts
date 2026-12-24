import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Espace annonceur (controller.annonces.ts, migrate-annonces.js).
 * Colonnes JSON : tarifs_location, gps_polygone, cultures, details, images ;
 * toujours les relire avec lireListeJSON / lireObjetJSON (selon le serveur
 * MySQL ou MariaDB, le pilote renvoie un objet ou du texte).
 */
const id = { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true }

/** Personne ou entreprise autorisée à publier : demande -> validation par l'administration. */
export const Annonceurs = connect.define<Model<any, any>>('__tbl_ecom_annonceurs', {
    id,
    nom: { type: DataTypes.STRING(120), allowNull: false },
    contact_nom: DataTypes.STRING(120),
    phone: { type: DataTypes.STRING(20), allowNull: false },
    email: DataTypes.STRING(160),
    adresse: DataTypes.STRING(200),
    activite: DataTypes.STRING(600),
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_attente' }, // en_attente | active | rejetee | inactive
    motif_rejet: DataTypes.STRING(500),
    id_user: DataTypes.INTEGER,
    demande_par: DataTypes.INTEGER,
    traite_par: DataTypes.INTEGER,
    date_traitement: DataTypes.DATE,
}, { timestamps: true, freezeTableName: true })

export const Annonces = connect.define<Model<any, any>>('__tbl_ecom_annonces', {
    id,
    reference: DataTypes.STRING(30),
    id_annonceur: { type: DataTypes.INTEGER, allowNull: false },
    type: { type: DataTypes.STRING(20), allowNull: false },
    operation: { type: DataTypes.STRING(20), allowNull: false },
    titre: { type: DataTypes.STRING(140), allowNull: false },
    description: DataTypes.TEXT,
    prix: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false },
    negociable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    tarifs_location: DataTypes.JSON,
    id_province: DataTypes.INTEGER,
    id_territoire: DataTypes.INTEGER,
    adresse: DataTypes.STRING(200),
    phone_contact: DataTypes.STRING(20),
    whatsapp: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    superficie_ha: DataTypes.DECIMAL(12, 4),
    superficie_mesuree: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    gps_polygone: DataTypes.JSON,
    perimetre_m: DataTypes.DECIMAL(12, 2),
    gps_latitude: DataTypes.DECIMAL(10, 7),
    gps_longitude: DataTypes.DECIMAL(10, 7),
    cultures: DataTypes.JSON,
    culture_autre: DataTypes.STRING(160),
    categorie_materiel: DataTypes.STRING(30),
    details: DataTypes.JSON,
    images: DataTypes.JSON,
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'brouillon' }, // brouillon | publiee | suspendue
    motif_suspension: DataTypes.STRING(500),
    conclue: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    date_publication: DataTypes.DATE,
    date_expiration: DataTypes.DATE,
    vues: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { timestamps: true, paranoid: true, freezeTableName: true })

/** Prix d'une période de visibilité, réglé dans l'administration. */
export const TarifsVisibilite = connect.define<Model<any, any>>('__tbl_ecom_tarifs_visibilite', {
    id,
    mois: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    prix: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    devise: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'USD' },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { timestamps: true, freezeTableName: true })

/** Paiement d'une période : le prix et la durée sont recopiés, un changement de tarif ne le modifie pas. */
export const PaiementsAnnonces = connect.define<Model<any, any>>('__tbl_ecom_paiements_annonces', {
    id,
    id_annonce: { type: DataTypes.INTEGER, allowNull: false },
    id_annonceur: { type: DataTypes.INTEGER, allowNull: false },
    reference: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    mois: { type: DataTypes.INTEGER, allowNull: false },
    prix: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false },
    telephone: DataTypes.STRING(20),
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_attente' }, // en_attente | paye | echoue
    date_paiement: DataTypes.DATE,
    debut: DataTypes.DATE,
    fin: DataTypes.DATE,
}, { timestamps: true, freezeTableName: true })
