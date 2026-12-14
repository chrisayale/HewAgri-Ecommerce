import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IHasrole, IHistoriesstock, IRoles, IUsers } from '__enums/enum.interfacemodels';
import { Roles } from './model.roles';
import { Users } from './model.users';
import { Produits } from './model.produits';
import { Categories } from './model.categories';
import { Unites } from './model.unitemesures';
import { Cooperatives } from './model.cooperatives';
import { Stocks } from './model.stocks';
import { now } from '../__helpers/helper.moment';

export interface IHistoriesstocks extends Model<IHistoriesstock>, IHistoriesstock { }

export const Historiquesmembersstocks = connect.define<IHistoriesstocks>('__tbl_ecom_historiquesstocks', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    date_production: DataTypes.STRING,
    qte: DataTypes.INTEGER,
    // Quantité restante de CE lot précis (initialisée à `qte` à la
    // livraison, décrémentée à chaque consommation FIFO/FEFO - voir
    // Services.consommerStockLots). NULL pour les lignes créées avant
    // l'ajout de ce champ (voir migrate-stock-saison-fifo.js : backfillées
    // à `qte` puisque rien n'a jamais pu les consommer avant ce mécanisme).
    qte_restante: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    TblEcomUserId: {
        type: DataTypes.INTEGER,
        references: {
            model: Users,
            key: 'id'
        }
    },
    TblEcomProduitId: {
        type: DataTypes.INTEGER,
        references: {
            model: Produits,
            key: 'id'
        }
    },
    TblEcomCategoryId: {
        type: DataTypes.INTEGER,
        references: {
            model: Categories,
            key: 'id'
        }
    },
    TblEcomUnitesmesureId: {
        type: DataTypes.INTEGER,
        references: {
            model: Unites,
            key: 'id'
        }
    },
    TblEcomCooperativeId: {
        type: DataTypes.INTEGER,
        references: {
            model: Cooperatives,
            key: 'id'
        }
    },
    TblEcomStockId: {
        type: DataTypes.INTEGER,
        references: {
            model: Stocks,
            key: 'id'
        }
    },
    // Prix réel à la date de CETTE livraison (voir controller.stocks.in()).
    // Reste null pour les lignes créées avant l'ajout de ce champ : le
    // prix historique de ces livraisons-là n'est pas récupérable et ne
    // doit jamais être rétrofabriqué depuis le prix courant.
    prix_unitaire: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    currency: {
        type: DataTypes.STRING,
        allowNull: true
    },
    montant_cdf: {
        // qte * prix_unitaire, déjà converti en CDF si la livraison était en USD.
        type: DataTypes.FLOAT,
        allowNull: true
    },
    // Déductions snapshotées à LA LIVRAISON (voir helper.deductionsapprovisionnement.ts
    // et controller.stocks.ts in()) - jamais recalculées après coup, même si
    // Configs.commission_price ou Cooperatives.taux_commission_vente changent
    // ensuite. NULL pour les lignes créées avant l'ajout de ces champs.
    montant_commission_kivugreen: {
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
    // Suivi du paiement KivuGreen-HewAgri -> coopérative (voir reçu
    // approvisionnement : paiement après validation qualité/quantité, sous
    // 7 jours). Transition via controller.stocks.ts validerQualiteKivugreen()/
    // payerKivugreen() - réservé platformAdminOnly (jamais la coopérative
    // elle-même, voir cooperativeIsolation.platformAdminOnly).
    statut_validation_kivugreen: {
        type: DataTypes.ENUM('en_attente', 'validee', 'payee'),
        defaultValue: 'en_attente',
        allowNull: false,
    },
    date_validation_qualite: {
        type: DataTypes.DATEONLY,
        allowNull: true,
    },
    date_paiement_kivugreen: {
        type: DataTypes.DATEONLY,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: false,
    timestamps: true,
    // indexes: [
    //     {
    //         unique: true,
    //         fields: ['TblEcomRoleId', 'TblEcomUserId']
    //     }
    // ]
});

// Historiquesmembersstocks.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Historiquesmembersstocks` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });

