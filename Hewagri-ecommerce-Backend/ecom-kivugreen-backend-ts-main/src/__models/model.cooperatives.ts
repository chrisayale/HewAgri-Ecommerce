import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ICooperative, IProvinces, IRoles, ITerritoires, IUsers, IVillages } from '__enums/enum.interfacemodels';
import { now } from '../__helpers/helper.moment';

export interface Coopec extends Model<ICooperative>, ICooperative { }

export const Cooperatives = connect.define<Coopec>('__tbl_ecom_cooperatives', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    logo: {
        type: DataTypes.STRING,
        defaultValue: "",
        allowNull: true
    },
    id_territoire: DataTypes.INTEGER,
    id_province: DataTypes.INTEGER,
    coordonnees_gps: DataTypes.STRING,
    adresse: DataTypes.STRING,
    phone: DataTypes.STRING,
    email: DataTypes.STRING,
    num_enregistrement: DataTypes.STRING,
    file: DataTypes.STRING,
    isformel: DataTypes.INTEGER,
    sigle: DataTypes.STRING,
    cooperative: {
        type: DataTypes.STRING,
        // unique: true
    },
    id_adjoint: DataTypes.INTEGER,
    id_responsable: DataTypes.INTEGER,
    description: DataTypes.STRING,
    id_category: DataTypes.INTEGER,
    // Cycle demande -> validation : une "demande" (ecommerce/mobile POS) crée
    // toujours une ligne 'en_attente' - seul le super_admin peut la faire
    // passer à 'active' (ou 'rejetee'). Une création directe par le
    // super_admin (controller.cooperatives.ts add()) reste 'active' par
    // défaut, comme avant l'introduction de ce cycle. 'inactive' : coopérative
    // déjà validée, suspendue par le super_admin (désactiver()), réactivable.
    statut: {
        type: DataTypes.ENUM('en_attente', 'active', 'rejetee', 'inactive'),
        defaultValue: 'active',
        allowNull: false
    },
    // Qui a soumis la demande (Users.id) - null pour une création directe.
    demande_par: DataTypes.INTEGER,
    motif_rejet: DataTypes.STRING,
    // Date de création RÉELLE de la coopérative (déclarée), distincte de
    // `createdAt` (date d'insertion en base) - alimente
    // dossier.cooperative.date_creation dans le dossier de crédit agricole
    // (voir helper.dossierscredit.ts / controller.dossierscredit.ts), au
    // lieu de toujours figurer dans `_a_completer`.
    date_creation: DataTypes.DATEONLY,
    // Effectif déclaré par la coopérative elle-même, à comparer au nombre de
    // membres réellement digitalisés (Hasmembers) pour suivre le taux de
    // digitalisation - voir __controllerCooperatives.getonebyid.
    nombre_membres_declares: DataTypes.INTEGER,
    // Code PIN à 4 chiffres (jamais le pin en clair) utilisé pour
    // l'authentification/accès coopérative - voir helper.passwords.ts
    // (même hashage bcrypt que les mots de passe Users) et
    // __controllerCooperatives.verifierPin. Exclu par défaut des réponses
    // (defaultScope ci-dessous).
    pin_hash: DataTypes.STRING,
    // Moyens de paiement déclarés - voir controller.cooperatives.ts
    // validerMoyensPaiement(). mobile_money : 1 à 4 entrées obligatoires
    // {operateur, numero, nom_compte}. comptes_bancaires : 0 à 4 entrées
    // facultatives {nom_compte, numero_compte, banque}.
    mobile_money: DataTypes.JSON,
    comptes_bancaires: DataTypes.JSON,
    // Comité de gestion - voir controller.cooperatives.ts validerComiteGestion().
    // Tableau {nom, role, autre_role?} - role 'Autre' nécessite autre_role.
    comite_gestion: DataTypes.JSON,
    // Cultures cultivées par les membres - tableau de libellés (liste
    // prédéfinie + saisie libre côté formulaire).
    cultures_cultivees: DataTypes.JSON,
    // Parcelles/champs COMMUNAUTAIRES achetés par la coopérative elle-même
    // (distincts des parcelles de chaque membre, voir model.parcelles.ts) -
    // déclarés ici à l'enregistrement, pas encore des lignes __tbl_ecom_parcelles
    // (pas de id_user propriétaire individuel pertinent à ce stade ; leur
    // création formelle dans Parcelles reste un chantier séparé).
    a_parcelles_communautaires: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false
    },
    parcelles_communautaires: DataTypes.JSON,
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: true,
    timestamps: false,
    freezeTableName: true,
    indexes: [
        {
            unique: true,
            fields: ['sigle', 'cooperative']
        }
    ],
    defaultScope: {
        attributes: { exclude: ['pin_hash'] }
    },
    scopes: {
        withPin: {}
    }
});

// Cooperatives.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Cooperatives` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
