import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * HewAgri AI (controller.hewagriai.ts, migrate-hewagri-ai.js). La colonne JSON
 * « rapport » se relit avec lireObjetJSON (helper.annonces.ts).
 */
const id = { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true }
const options = { timestamps: true, freezeTableName: true }
/** Fiches proposées par un compte puis validées par l'administration. */
const validation = {
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_attente' }, // en_attente | validee | rejetee
    motif_rejet: DataTypes.STRING(500),
    propose_par: DataTypes.INTEGER,
    traite_par: DataTypes.INTEGER,
}

export const DiagnosticsIA = connect.define<Model<any, any>>('__tbl_ecom_ia_diagnostics', {
    id,
    id_user: { type: DataTypes.INTEGER, allowNull: false },
    media: { type: DataTypes.STRING(10), allowNull: false }, // photo | video
    image: DataTypes.STRING(160), // photo réduite, ou aperçu de la vidéo ; la vidéo n'est pas conservée
    domaine: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'auto' },
    espece_indiquee: DataTypes.STRING(120),
    notes: DataTypes.STRING(600),
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_cours' }, // en_cours | termine | echoue
    erreur: DataTypes.STRING(300),
    rapport: DataTypes.JSON,
    categorie: DataTypes.STRING(10),
    diagnostic: DataTypes.STRING(200),
    etat: DataTypes.STRING(20),
    urgence: DataTypes.STRING(20),
    modele: DataTypes.STRING(60),
    jetons_entree: DataTypes.INTEGER,
    jetons_sortie: DataTypes.INTEGER,
    duree_ms: DataTypes.INTEGER,
    masque: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // retiré de l'historique, encore compté dans les plafonds
}, options)

export const QuestionsIA = connect.define<Model<any, any>>('__tbl_ecom_ia_questions', {
    id,
    id_diagnostic: { type: DataTypes.INTEGER, allowNull: false },
    id_user: { type: DataTypes.INTEGER, allowNull: false },
    question: { type: DataTypes.STRING(600), allowNull: false },
    reponse: DataTypes.TEXT,
    jetons_entree: DataTypes.INTEGER,
    jetons_sortie: DataTypes.INTEGER,
}, options)

export const ExpertsIA = connect.define<Model<any, any>>('__tbl_ecom_ia_experts', {
    id,
    type: { type: DataTypes.STRING(20), allowNull: false }, // agronome | veterinaire | pharmacie
    nom: { type: DataTypes.STRING(120), allowNull: false },
    organisation: DataTypes.STRING(160),
    phone: { type: DataTypes.STRING(20), allowNull: false },
    email: DataTypes.STRING(160),
    adresse: { type: DataTypes.STRING(200), allowNull: false },
    gps_latitude: DataTypes.DECIMAL(10, 7),
    gps_longitude: DataTypes.DECIMAL(10, 7),
    specialites: DataTypes.STRING(400),
    horaires: DataTypes.STRING(120),
    ...validation,
}, options)

export const TraitementsIA = connect.define<Model<any, any>>('__tbl_ecom_ia_traitements', {
    id,
    nom: { type: DataTypes.STRING(140), allowNull: false },
    categorie: { type: DataTypes.STRING(10), allowNull: false }, // plante | volaille | mixte
    matiere_active: { type: DataTypes.STRING(200), allowNull: false },
    cibles: { type: DataTypes.STRING(400), allowNull: false },
    mode_emploi: { type: DataTypes.TEXT, allowNull: false },
    precautions: DataTypes.STRING(800),
    conditionnement: DataTypes.STRING(120),
    fabricant: DataTypes.STRING(140),
    homologation: DataTypes.STRING(80),
    conservation: DataTypes.STRING(240),
    id_expert: DataTypes.INTEGER, // point de vente
    en_stock: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    ...validation,
}, options)

/** Une seule ligne (id 1) : clé Gemini saisie dans l'administration, chiffrée (helper.chiffrement.ts). */
export const ReglagesIA = connect.define<Model<any, any>>('__tbl_ecom_ia_reglages', {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    cle_chiffree: DataTypes.STRING(800),
    cle_fin: DataTypes.STRING(4),
    modifie_par: DataTypes.INTEGER,
}, options)
