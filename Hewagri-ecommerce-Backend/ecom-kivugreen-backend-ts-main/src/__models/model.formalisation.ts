import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Formalisation des coopératives auprès du Guichet unique (service de l'État) :
 *  - DemandesFormalisation : demandes lancées par une coopérative (POS),
 *    traitées par un agent du Guichet dans l'espace formalisation e-commerce ;
 *  - AgentsGuichet : comptes des agents du Guichet, créés par le super-admin
 *    (rôle 9 guichet_unique, code PIN envoyé par SMS).
 * Tables créées par migrate-formalisation-guichet.js (pas de sync en prod).
 */

export interface IDemandeFormalisation {
    id?: number
    reference?: string | null
    TblEcomCooperativeId: number
    documents_demandes: any
    forme_juridique_visee?: string | null
    message?: string | null
    statut?: string
    motif?: string | null
    historique?: any
    demande_par?: number | null
    agent_id?: number | null
    date_prise_en_charge?: Date | null
    date_cloture?: Date | null
    createdAt?: Date
    updatedAt?: Date
}
export interface DemandeFormalisation extends Model<IDemandeFormalisation>, IDemandeFormalisation { }

export const DemandesFormalisation = connect.define<DemandeFormalisation>('__tbl_ecom_demandes_formalisation', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    reference: { type: DataTypes.STRING(30), allowNull: true, unique: true },
    TblEcomCooperativeId: { type: DataTypes.INTEGER, allowNull: false },
    // Catégories de documents demandées (helper.demandeformalisation.ts CATEGORIES_DOCUMENTS_ETAT).
    documents_demandes: { type: DataTypes.JSON, allowNull: false },
    forme_juridique_visee: { type: DataTypes.STRING(30), allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: true },
    statut: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'soumise' },
    // Motif du rejet ou dernière demande de complément.
    motif: { type: DataTypes.TEXT, allowNull: true },
    historique: { type: DataTypes.JSON, allowNull: true },
    demande_par: { type: DataTypes.INTEGER, allowNull: true },
    agent_id: { type: DataTypes.INTEGER, allowNull: true },
    date_prise_en_charge: { type: DataTypes.DATE, allowNull: true },
    date_cloture: { type: DataTypes.DATE, allowNull: true },
}, { timestamps: true, freezeTableName: true })

export interface IAgentGuichet {
    id?: number
    TblEcomUserId: number
    service: string
    fonction?: string | null
    statut?: string
    cree_par?: number | null
    createdAt?: Date
    updatedAt?: Date
}
export interface AgentGuichet extends Model<IAgentGuichet>, IAgentGuichet { }

export const AgentsGuichet = connect.define<AgentGuichet>('__tbl_ecom_agents_guichet', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    TblEcomUserId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    // Service de rattachement (ex. « Guichet unique de création d'entreprise - Goma »).
    service: { type: DataTypes.STRING(160), allowNull: false },
    fonction: { type: DataTypes.STRING(120), allowNull: true },
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'actif' },
    cree_par: { type: DataTypes.INTEGER, allowNull: true },
}, { timestamps: true, freezeTableName: true })
