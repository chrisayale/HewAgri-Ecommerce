import { DataTypes } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Ventes directes d'une coopérative (comptoir, POS) : le client paie la
 * coopérative elle-même, en espèces ou par Mobile Money.
 *
 * Volontairement séparées de model.commandes.ts : une commande e-commerce est
 * encaissée par KivuGreen, qui retient sa commission puis reverse le net
 * (controller.reversements.ts). Une vente directe ne doit jamais entrer dans
 * ce circuit. Seul le stock est commun.
 */
export const VentesDirectes = connect.define<any>('__tbl_ecom_ventesdirectes', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    reference: { type: DataTypes.STRING(20), allowNull: true, unique: true },
    // Générée par le POS : renvoyer la même vente (réseau coupé, double appui) ne vend pas deux fois.
    cle_client: { type: DataTypes.STRING(60), allowNull: false },
    id_cooperative: { type: DataTypes.INTEGER, allowNull: false },
    id_vendeur: { type: DataTypes.INTEGER, allowNull: true },
    client_nom: { type: DataTypes.STRING(120), allowNull: true },
    client_phone: { type: DataTypes.STRING(30), allowNull: true },
    mode: { type: DataTypes.STRING(15), allowNull: false }, // cash | mobile_money
    currency: { type: DataTypes.STRING(3), allowNull: false },
    total: { type: DataTypes.DECIMAL(16, 2), allowNull: false },
    taux_change: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    montant_recu: { type: DataTypes.DECIMAL(16, 2), allowNull: true },
    monnaie_rendue: { type: DataTypes.DECIMAL(16, 2), allowNull: true },
    // Compte de la coopérative qui a reçu l'argent, et référence du message de l'opérateur.
    operateur: { type: DataTypes.STRING(40), allowNull: true },
    compte_numero: { type: DataTypes.STRING(30), allowNull: true },
    numero_transaction: { type: DataTypes.STRING(60), allowNull: true },
    statut: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'validee' }, // validee | annulee
    motif_annulation: { type: DataTypes.STRING(255), allowNull: true },
    annulee_par: { type: DataTypes.INTEGER, allowNull: true },
    annulee_le: { type: DataTypes.DATE, allowNull: true },
}, { paranoid: false, timestamps: true, freezeTableName: true, indexes: [{ unique: true, name: 'uniq_vente_directe_cle', fields: ['id_cooperative', 'cle_client'] }] })

export const VentesDirectesLignes = connect.define<any>('__tbl_ecom_ventesdirectes_lignes', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_vente: { type: DataTypes.INTEGER, allowNull: false },
    id_cooperative: { type: DataTypes.INTEGER, allowNull: false },
    id_produit: { type: DataTypes.INTEGER, allowNull: false },
    produit: { type: DataTypes.STRING(160), allowNull: false },
    unite: { type: DataTypes.STRING(60), allowNull: true },
    qte: { type: DataTypes.INTEGER, allowNull: false },
    prix_unitaire: { type: DataTypes.DECIMAL(16, 2), allowNull: false },
    total: { type: DataTypes.DECIMAL(16, 2), allowNull: false },
    // Lots FIFO/FEFO consommés [{ id_historique, id_membre, qte }] : traçabilité
    // vers le producteur, et remise en stock exacte en cas d'annulation.
    lots: { type: DataTypes.JSON, allowNull: true },
}, { paranoid: false, timestamps: true, freezeTableName: true })
