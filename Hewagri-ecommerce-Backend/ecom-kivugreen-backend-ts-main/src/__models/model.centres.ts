import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Réseau logistique défini par l'administrateur (voir controller.centres.ts) :
 *
 * - CENTRE : centre de collecte, de récupération de la production ou de
 *   déchargement - nom, ville ou cité, adresse exacte. Chaque coopérative
 *   CHOISIT son centre dans le POS (Cooperatives.id_centre_collecte), elle ne
 *   l'écrit plus.
 * - TRAJET : d'un centre vers une ville de livraison (zone, normalement avec
 *   entrepôt), délai prévu, point de déchargement facultatif. Le transporteur
 *   ne crée pas de trajet : il choisit les trajets disponibles et fixe
 *   seulement son prix (Transporteurs.trajets : { id_trajet, prix, unite, devise }).
 *
 * Tables créées en production par migrate-centres-trajets.js.
 */
export type TypeCentre = 'collecte' | 'recuperation' | 'dechargement'

export interface ICentre {
    id?: number
    nom: string
    type: TypeCentre
    ville: string
    province?: string | null
    adresse: string
    telephone?: string | null
    actif: boolean
    createdby?: number | null
}

export interface Centre extends Model<ICentre>, ICentre { }

export const Centres = connect.define<Centre>('__tbl_ecom_centres', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nom: { type: DataTypes.STRING(120), allowNull: false },
    type: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'collecte' },
    ville: { type: DataTypes.STRING(120), allowNull: false },
    province: { type: DataTypes.STRING(80), allowNull: true },
    adresse: { type: DataTypes.STRING(255), allowNull: false },
    telephone: { type: DataTypes.STRING(30), allowNull: true },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: true, timestamps: true, freezeTableName: true })

export type UniteDelai = 'heure' | 'jour' | 'semaine' | 'mois'

export interface ITrajetReseau {
    id?: number
    id_centre_depart: number
    /** Ville de livraison (ZonesLivraison), normalement avec entrepôt. */
    id_zone_arrivee: number
    /** Point de déchargement précis dans la ville (Centres), sinon l'entrepôt de la zone. */
    id_centre_arrivee?: number | null
    delai: number
    delai_unite: UniteDelai
    actif: boolean
    createdby?: number | null
}

export interface TrajetReseau extends Model<ITrajetReseau>, ITrajetReseau { }

export const TrajetsReseau = connect.define<TrajetReseau>('__tbl_ecom_trajets_reseau', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_centre_depart: { type: DataTypes.INTEGER, allowNull: false },
    id_zone_arrivee: { type: DataTypes.INTEGER, allowNull: false },
    id_centre_arrivee: { type: DataTypes.INTEGER, allowNull: true },
    delai: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    delai_unite: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'jour' },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: true, timestamps: true, freezeTableName: true })
