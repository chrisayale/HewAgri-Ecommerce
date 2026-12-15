import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IUsers } from '__enums/enum.interfacemodels';
import { v4 as uuidv4 } from 'uuid';
import { now } from '../__helpers/helper.moment';

export interface User extends Model<IUsers>, IUsers { }

export const Users = connect.define<User>('__tbl_ecom_users', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    nom: DataTypes.STRING,
    avatar: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: `assets/as_avatar/defaultavatar.png`
    },
    postnom: DataTypes.STRING,
    prenom: DataTypes.STRING,
    phone: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true
    },
    email: {
        type: DataTypes.STRING,
        unique: true
    },
    date_naiss: DataTypes.STRING,
    sexe: DataTypes.STRING,
    idprovince: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idterritoire: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idvillage: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idpays: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idchefferie: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Adresse précise / lieu-dit saisie à l'enrôlement (POS).
    adresse_lieu_dit: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    idgroupement: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Coopérative principale (multi-appartenance) - fixée une seule fois à
    // la première inscription (controller.users.ts register()), jamais
    // réécrite par un rattachement secondaire (controller.members.ts
    // attacher()). Pas de référence FK déclarée ici pour éviter un import
    // circulaire avec model.cooperatives.ts (même convention qu'idprovince).
    cooperative_principale_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Agriculteur sans téléphone personnel (voir controller.users.ts
    // register()) : son compte @kivugreen.cd reste son seul identifiant de
    // connexion unique ; `phone` (ci-dessus) reste alors NULL - jamais
    // rempli avec telephone_proche, qui peut être PARTAGÉ entre plusieurs
    // membres d'une même famille et romprait l'unicité de `phone`.
    a_telephone: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    },
    lien_proche: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    lien_proche_autre: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    nom_proche: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    telephone_proche: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    hectare_cultive: {
        type: DataTypes.STRING,
        defaultValue: 0
    },
    // Cultures phares (principales) - JSON array of culture IDs
    culturesPhares: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: []
    },
    // Types d'agriculture - JSON array of type IDs
    typeAgriculture: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: []
    },
    isvalidated: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    uuid: {
        type: DataTypes.STRING,
        defaultValue: uuidv4()
    },
    password: DataTypes.STRING,
    // Code PIN (4 chiffres) pour la connexion rapide par scan de carte membre
    // (voir controller.users.ts definirpin()/loginparcarte()) - optionnel,
    // distinct du mot de passe, jamais défini par défaut à l'inscription.
    pin_hash: {
        type: DataTypes.STRING,
        allowNull: true,
    },

    // === KYC Extended Fields ===
    // Civil status: celibataire, marie, divorce, veuf
    etat_civil: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Household size
    taille_menage: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 1
    },
    // ID Document type: CNI, Passeport, Permis, Autre
    type_piece_identite: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // ID Document number
    numero_piece_identite: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Mobile Money phone number
    telephone_mobile_money: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Mobile Money operator: M-Pesa, Airtel Money, Orange Money, Afrimoney
    operateur_mobile_money: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Cooperative seniority in years
    anciennete_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    // Total contributions to cooperative
    cotisations_cooperative: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: 0
    },
    // Année d'adhésion à la coopérative
    annee_adhesion: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Zone de délivrance de la pièce d'identité
    zone_delivrance_piece: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Verification status: en_attente, verifie, rejete
    statut_verification: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'en_attente'
    },
    // Verification date
    date_verification: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Verified by (admin user id)
    verifie_par: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // KYC completion percentage
    kyc_completion: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    // Consentement KYC
    consent_kyc: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    // Consentement accepté (explicit)
    consent_accepted: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    // Date/heure du consentement
    consent_at: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Agent collecteur (ID de l'utilisateur qui a collecté les données)
    collecteur_agent_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Timestamp du consentement
    consent_timestamp: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Client UUID for offline idempotence
    client_uuid: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: false,
    timestamps: true,
    indexes: [
        {
            unique: true,
            fields: ['phone', 'email']
        }
    ]
});

// Les associations seront définies dans un fichier d'initialisation séparé
// pour éviter les problèmes de redéfinition dynamique dans les contrôleurs

// Users.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Users` ');
//     })
//     .catch((error: any) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
