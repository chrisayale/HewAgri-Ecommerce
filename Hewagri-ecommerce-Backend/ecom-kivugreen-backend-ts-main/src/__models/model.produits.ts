import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IProduit } from '../__enums/enum.interfacemodels';
import { now } from '../__helpers/helper.moment';

export interface Produit extends Model<IProduit>, IProduit { }

export const Produits = connect.define<Produit>('__tbl_ecom_produits', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    tva: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
        allowNull: true
    },
    produit: {
        type: DataTypes.STRING,
        unique: true
    },
    // Image principale (inchangée, lue par tous les écrans existants) +
    // jusqu'à 2 images additionnelles, facultatives (galerie fiche produit).
    image: DataTypes.STRING,
    image2: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    image3: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    id_unity: DataTypes.INTEGER,
    id_category: DataTypes.INTEGER,
    id_souscategory: DataTypes.INTEGER,
    description: DataTypes.STRING,
    createdby: DataTypes.INTEGER,
    // Ciblage défini par le super_admin (voir controller.produits.ts) :
    // visible sur le marketplace (vente) et/ou disponible pour
    // l'enregistrement de production (POS). Les deux peuvent être actifs,
    // l'un seul, ou aucun (produit retiré sans le supprimer).
    actif_marketplace: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        allowNull: false
    },
    actif_production: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        allowNull: false
    },
    // Méthode de gestion de stock du produit - voir helper.stockallocation.ts
    // trierLots()/allouerStock() pour son application aux sorties/allocations.
    methode_gestion_stock: {
        type: DataTypes.ENUM('FIFO', 'FEFO'),
        defaultValue: 'FIFO',
        allowNull: false
    },
    // Unité de mesure principale d'affichage/vente (ex. sac, caisse, bidon,
    // tonne, kg) + son équivalence en kg (ex. 1 sac = 170 kg) - distinct du
    // catalogue __tbl_ecom_unitesmesures (id_unity, déjà utilisé par le
    // stock/les commandes) : ce sont des champs déclaratifs propres au
    // produit, affichés sur sa fiche (voir controller.produits.ts).
    unite_mesure: {
        type: DataTypes.STRING,
        defaultValue: 'kg',
        allowNull: false
    },
    // Emballage de vente en gros (catalogue __tbl_ecom_emballages, ex. « Sac
    // bande rouge ») : quand il est défini, unite_mesure = nom de l'emballage
    // et equivalence_kg = poids net d'un emballage de CE produit. Stock,
    // offres, prix et commandes sont alors comptés par emballage.
    id_emballage: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    equivalence_kg: {
        type: DataTypes.FLOAT,
        defaultValue: 1,
        allowNull: false
    },
    // Quantité minimum que l'e-commerce doit accepter pour ce produit - voir
    // Services.placecommande (serives.all.ts), qui rejette toute ligne de
    // commande en-dessous de ce seuil.
    qte_min_commande: {
        type: DataTypes.INTEGER,
        defaultValue: 1,
        allowNull: false
    },
    // Fiche technique déclarative : { variete?, origine?, qualite?,
    // conditionnement?, conservation?, libres?: {cle,valeur}[] } - voir
    // validerCaracteristiques() dans controller.produits.ts.
    caracteristiques: {
        type: DataTypes.JSON,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }

}, { paranoid: true, timestamps: false, freezeTableName: true });

// Produits.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Produits` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
