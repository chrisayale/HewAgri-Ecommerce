import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Zone de livraison ciblée (ville desservie, avec ou sans entrepôt
 * KivuGreen-HewAgri) - gérée par le super_admin, voir
 * controller.zoneslivraison.ts et helper.transport.ts.
 *
 * Tarif transport d'une commande vers cette zone (CDF) :
 *   acheminement = prix_kg x poids total de la commande (jusqu'à la zone)
 * + forfait de la modalité de remise (entrepôt / proximité / domicile)
 * + supplément du niveau de service choisi (Typelivraisons : Standard, Express…)
 * Un forfait NULL = modalité non proposée dans cette zone.
 */
export interface IZoneLivraison {
    id?: number
    ville: string
    province?: string | null
    est_entrepot: boolean
    nom_entrepot?: string | null
    adresse_entrepot?: string | null
    telephone?: string | null
    tarifs_emballage?: Record<string, number> | null
    prix_kg: number
    forfait_entrepot?: number | null
    forfait_proximite?: number | null
    forfait_domicile?: number | null
    delai_min_jours: number
    delai_max_jours: number
    actif: boolean
    ordre?: number
    createdby?: number | null
}

export interface ZoneLivraison extends Model<IZoneLivraison>, IZoneLivraison { }

export const ZonesLivraison = connect.define<ZoneLivraison>('__tbl_ecom_zoneslivraison', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    ville: { type: DataTypes.STRING, allowNull: false },
    province: { type: DataTypes.STRING, allowNull: true },
    est_entrepot: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    nom_entrepot: { type: DataTypes.STRING, allowNull: true },
    adresse_entrepot: { type: DataTypes.STRING, allowNull: true },
    telephone: { type: DataTypes.STRING, allowNull: true },
    // Transport payé par emballage : { [id_emballage]: prix CDF par sac }.
    tarifs_emballage: { type: DataTypes.JSON, allowNull: true },
    prix_kg: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    forfait_entrepot: { type: DataTypes.FLOAT, allowNull: true },
    forfait_proximite: { type: DataTypes.FLOAT, allowNull: true },
    forfait_domicile: { type: DataTypes.FLOAT, allowNull: true },
    delai_min_jours: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    delai_max_jours: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    ordre: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, {
    paranoid: true,
    timestamps: true,
    freezeTableName: true,
});
