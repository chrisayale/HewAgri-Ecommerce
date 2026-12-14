import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ICommande } from '../__enums/enum.interfacemodels';
import { now } from '../__helpers/helper.moment';

import dotenv from 'dotenv';

dotenv.config()

const { APP_ESCAPESTRING } = process.env

export interface Commande extends Model<ICommande>, ICommande { }

export const Commandes = connect.define<Commande>('__tbl_ecom_commandes', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_unity: {
        type: DataTypes.INTEGER,
        defaultValue: 1,
        allowNull: false
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        defaultValue: 2,
        allowNull: false
    },
    transaction: DataTypes.STRING,
    real_transaction: DataTypes.STRING,
    id_produit: DataTypes.INTEGER,
    qte: DataTypes.INTEGER,
    prix_total: DataTypes.FLOAT,
    prix_unit: DataTypes.FLOAT,
    currency: DataTypes.STRING,
    payament_phone: DataTypes.STRING,
    type_livraison: DataTypes.INTEGER,
    description: DataTypes.STRING,
    is_pending: DataTypes.INTEGER,
    state: DataTypes.INTEGER, // 0: non paye' | 1: Annuler | 2: Encours de livr | 3: Possibilite liv 4: livree'
    createdby: DataTypes.INTEGER,
    updatedby: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
        allowNull: true
    },
    shipped_to: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: APP_ESCAPESTRING
    },
    // Snapshot du taux de commission coopérative appliqué À LA VENTE (voir
    // Services.placecommande, serives.all.ts) - jamais recalculé après coup.
    // NULL pour les commandes créées avant l'ajout de ce champ (pas de taux
    // rétrofabriqué pour l'historique).
    taux_commission_applique: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    montant_commission_cooperative: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    montant_net_producteur: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    // Ventilation du paiement CLIENT confirmé - voir helper.commissioncooperative.ts
    // calculerCommissionKivugreen() / Services.placecommande. Axe distinct
    // de montant_commission_cooperative/montant_net_producteur ci-dessus
    // (répartition interne coopérative <-> producteur) : ici c'est la part
    // que KivuGreen-HewAgri retient sur le prix total payé par le client,
    // et ce qui reste dû à la coopérative (voir model.reversements.ts).
    taux_commission_kivugreen_applique: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    montant_commission_kivugreen: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    montant_net_cooperative: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    // Frais de transfert coopérative -> entrepôt KivuGreen, snapshotés À LA
    // VENTE (voir model.fraistransferts.ts) - déjà inclus dans prix_total.
    frais_transfert_unitaire: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    frais_transfert_total: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date(),
        allowNull: true
    }

}, { paranoid: true, timestamps: false, freezeTableName: true });

// Commandes.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Commandes` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
