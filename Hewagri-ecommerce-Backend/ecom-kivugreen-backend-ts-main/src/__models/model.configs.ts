import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ICategorie, IConfigs } from '../__enums/enum.interfacemodels';

export interface Config extends Model<IConfigs>, IConfigs { }

export const Configs = connect.define<Config>('__tbl_ecom_configs', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    taux_change: DataTypes.FLOAT,
    commission_price: DataTypes.FLOAT,
    // Prix de la carte membre PVC, toujours en CDF (devise principale de la
    // plateforme) - converti à l'affichage/au paiement via taux_change pour
    // un paiement en USD (voir helper.cartemembre.ts).
    prix_carte_membre: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 5000
    },
    // Prix de la carte coopérative PVC, distinct du prix de la carte membre
    // - même convention (CDF principale, conversion USD via taux_change).
    prix_carte_cooperative: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 15000
    },
    // Pénalité (CDF) appliquée à une coopérative qui refuse une commande
    // marketplace déjà payée - voir helper.preparationcommande.ts /
    // controller.preparationscommande.ts refuser().
    penalite_refus_commande: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 10000
    },
    // Active/désactive le bouton "paiement automatique via API" pour les
    // reversements KivuGreen-HewAgri -> Coopérative - voir
    // controller.reversements.ts lancerAutomatique(). Désactivé par défaut :
    // le règlement manuel (avec preuve) reste toujours disponible.
    reversement_api_actif: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    // Numéro WhatsApp communiqué à l'acheteur dans le SMS de validation
    // qualité/quantité - voir controller.controlequalite.ts programmerPaiement().
    whatsapp_contact: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Prix de livraison par défaut (CDF) PAR mode - voir
    // Services.placecommande, helper.livraison.ts resoudrePrixLivraison()
    // (peut être surchargé au checkout).
    prix_livraison_entrepot: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 0
    },
    prix_livraison_proximite: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 0
    },
    prix_livraison_domicile: {
        type: DataTypes.FLOAT,
        allowNull: true,
        defaultValue: 0
    },
    // Canal d'envoi des codes de vérification (OTP, PIN, identifiants) et des
    // notifications : 'whatsapp' (défaut, SMS en secours), 'sms' ou 'les_deux'
    // - réglés dans l'administration, voir helper.canauxmessagerie.ts.
    canal_otp: {
        type: DataTypes.STRING(12),
        allowNull: true,
        defaultValue: 'whatsapp'
    },
    canal_notifications: {
        type: DataTypes.STRING(12),
        allowNull: true,
        defaultValue: 'whatsapp'
    },
    // Mode maintenance du site public (e-commerce) - activé/désactivé dans
    // l'administration (Plateforme > Maintenance du site), lu par le site via
    // GET /configurations/maintenance (route publique). L'administration, le
    // POS et l'API restent accessibles pendant la maintenance.
    maintenance_active: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    maintenance_titre: {
        type: DataTypes.STRING(120),
        allowNull: true,
    },
    maintenance_message: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    // Retour prévu (facultatif), affiché aux visiteurs.
    maintenance_fin: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Date d'activation, posée par le serveur à chaque mise en maintenance.
    maintenance_depuis: {
        type: DataTypes.DATE,
        allowNull: true,
    }

}, { paranoid: true, timestamps: false, freezeTableName: true });

// Configs.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Configs` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
