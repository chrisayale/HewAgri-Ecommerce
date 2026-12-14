import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IPreparationCommande } from '../__enums/enum.interfacemodels';

export interface PreparationCommande extends Model<IPreparationCommande>, IPreparationCommande { }

/**
 * Workflow de préparation/transfert d'une commande marketplace, PAR
 * coopérative ET par transaction (une transaction peut regrouper des
 * produits de plusieurs coopératives - voir model.commandes.ts/
 * Services.placecommande) - jamais par ligne Commandes individuelle,
 * puisque l'acceptation/préparation/transfert se décide au niveau de
 * l'EXPÉDITION (toutes les lignes d'une même coopérative pour cette
 * transaction), pas produit par produit. Voir
 * helper.preparationcommande.ts pour les transitions d'étape.
 */
export const PreparationsCommande = connect.define<PreparationCommande>('__tbl_ecom_preparationscommande', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    transaction: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    etape: {
        type: DataTypes.ENUM('nouvelle', 'acceptee', 'refusee', 'prete_transfert', 'transfert_prepare', 'en_route'),
        allowNull: false,
        defaultValue: 'nouvelle'
    },
    motif_refus: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    penalite_appliquee: {
        type: DataTypes.FLOAT,
        allowNull: true,
    },
    date_fin_preparation_proposee: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    statut_validation_preparation: {
        type: DataTypes.ENUM('en_attente', 'validee', 'refusee'),
        allowNull: true,
    },
    motif_refus_preparation: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    dernier_rappel_le: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    chauffeur_nom: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    vehicule_plaque: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    id_transporteur: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    date_depart: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
}, {
    paranoid: true,
    timestamps: true,
    indexes: [
        { unique: true, fields: ['transaction', 'id_cooperative'] }
    ]
});
