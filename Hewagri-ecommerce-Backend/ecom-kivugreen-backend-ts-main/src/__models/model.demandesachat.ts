import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Demandes d'achat des clients et offres des coopératives (voir
 * helper.demandesachat.ts, controller.demandesachat.ts). Tables créées en
 * production par migrate-demandes-achat.js.
 */
export interface IDemandeAchat {
    id?: number
    reference?: string | null
    id_client: number
    client_nom: string
    client_phone?: string | null
    id_produit?: number | null
    produit: string
    description?: string | null
    quantite: number
    unite: string
    prix_unitaire: number
    devise: string
    id_zone?: number | null
    lieu_livraison: string
    adresse_livraison?: string | null
    conditions_livraison: string
    date_livraison?: string | null
    conditions_paiement: string
    acompte_pct?: number | null
    delai_paiement_jours?: number | null
    modes_paiement: string[]
    date_limite: Date
    statut: string
    id_offre_retenue?: number | null
    nb_notifies?: number
    createdAt?: Date
    updatedAt?: Date
}

export interface DemandeAchat extends Model<IDemandeAchat>, IDemandeAchat { }

export const DemandesAchat = connect.define<DemandeAchat>('__tbl_ecom_demandes_achat', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    reference: { type: DataTypes.STRING(20), allowNull: true },
    id_client: { type: DataTypes.INTEGER, allowNull: false },
    client_nom: { type: DataTypes.STRING(120), allowNull: false },
    client_phone: { type: DataTypes.STRING(30), allowNull: true },
    id_produit: { type: DataTypes.INTEGER, allowNull: true },
    produit: { type: DataTypes.STRING(160), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    quantite: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    unite: { type: DataTypes.STRING(20), allowNull: false },
    prix_unitaire: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'CDF' },
    id_zone: { type: DataTypes.INTEGER, allowNull: true },
    lieu_livraison: { type: DataTypes.STRING(120), allowNull: false },
    adresse_livraison: { type: DataTypes.STRING(255), allowNull: true },
    conditions_livraison: { type: DataTypes.STRING(30), allowNull: false },
    date_livraison: { type: DataTypes.DATEONLY, allowNull: true },
    conditions_paiement: { type: DataTypes.STRING(20), allowNull: false },
    acompte_pct: { type: DataTypes.INTEGER, allowNull: true },
    delai_paiement_jours: { type: DataTypes.INTEGER, allowNull: true },
    modes_paiement: {
        type: DataTypes.STRING(120), allowNull: false, defaultValue: '[]',
        get(this: any) { try { const v = JSON.parse(this.getDataValue('modes_paiement') || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } },
        set(this: any, v: any) { this.setDataValue('modes_paiement', JSON.stringify(Array.isArray(v) ? v : [])) },
    },
    date_limite: { type: DataTypes.DATE, allowNull: false },
    statut: { type: DataTypes.STRING(15), allowNull: false, defaultValue: 'ouverte' },
    id_offre_retenue: { type: DataTypes.INTEGER, allowNull: true },
    nb_notifies: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { paranoid: true, timestamps: true, freezeTableName: true })

export interface IOffreDemande {
    id?: number
    id_demande: number
    id_cooperative: number
    quantite: number
    prix_unitaire: number
    delai_livraison_jours: number
    message?: string | null
    statut: string
    createdby?: number | null
    createdAt?: Date
    updatedAt?: Date
}

export interface OffreDemande extends Model<IOffreDemande>, IOffreDemande { }

export const OffresDemande = connect.define<OffreDemande>('__tbl_ecom_offres_demande', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_demande: { type: DataTypes.INTEGER, allowNull: false },
    id_cooperative: { type: DataTypes.INTEGER, allowNull: false },
    quantite: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    prix_unitaire: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    delai_livraison_jours: { type: DataTypes.INTEGER, allowNull: false },
    message: { type: DataTypes.STRING(500), allowNull: true },
    // envoyee | retenue | non_retenue | retiree
    statut: { type: DataTypes.STRING(15), allowNull: false, defaultValue: 'envoyee' },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: false, timestamps: true, freezeTableName: true })
