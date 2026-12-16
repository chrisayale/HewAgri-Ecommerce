import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Catalogue des emballages de vente en gros (ex. sac bande bleue, sac bande
 * rouge, sac bande jaune, caisse, bidon…) - géré par le super_admin, voir
 * controller.emballages.ts.
 *
 * Un produit vendu par emballage (Produits.id_emballage) est compté, stocké,
 * tarifé et commandé PAR EMBALLAGE : 2 « Sac bande rouge » de pommes de terre
 * = 2 x Produits.equivalence_kg (ex. 170 kg). capacite_kg est la capacité
 * nominale de l'emballage, reprise par défaut comme poids net du produit
 * (modifiable par produit : la densité varie d'une denrée à l'autre).
 */
export interface IEmballage {
    id?: number
    nom: string
    type: string
    repere?: string | null
    couleur?: string | null
    longueur_cm?: number | null
    largeur_cm?: number | null
    hauteur_cm?: number | null
    capacite_kg: number
    materiau?: string | null
    description?: string | null
    image?: string | null
    actif: boolean
    ordre: number
    createdby?: number | null
}

export interface Emballage extends Model<IEmballage>, IEmballage { }

export const Emballages = connect.define<Emballage>('__tbl_ecom_emballages', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nom: { type: DataTypes.STRING(120), allowNull: false },
    type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'sac' },
    repere: { type: DataTypes.STRING(80), allowNull: true },
    couleur: { type: DataTypes.STRING(9), allowNull: true },
    longueur_cm: { type: DataTypes.FLOAT, allowNull: true },
    largeur_cm: { type: DataTypes.FLOAT, allowNull: true },
    hauteur_cm: { type: DataTypes.FLOAT, allowNull: true },
    capacite_kg: { type: DataTypes.FLOAT, allowNull: false },
    materiau: { type: DataTypes.STRING(120), allowNull: true },
    description: { type: DataTypes.STRING(500), allowNull: true },
    image: { type: DataTypes.STRING, allowNull: true },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    ordre: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: true, timestamps: true, freezeTableName: true });
