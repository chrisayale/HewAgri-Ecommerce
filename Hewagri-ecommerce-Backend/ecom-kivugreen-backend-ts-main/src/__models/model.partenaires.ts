import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IPartenaire } from '../__enums/enum.interfacemodels';

export interface Partenaire extends Model<IPartenaire>, IPartenaire { }

/**
 * Partenaires "autres" (hors banques - voir model.banks.ts) : ONG,
 * fournisseurs, institutions, etc. Même cycle demande -> validation que les
 * banques (controller.partenaires.ts, statut en_attente/active/rejetee/
 * inactive) ; compte de connexion (id_responsable) optionnel, contrairement
 * aux banques où il est systématique.
 */
export const Partenaires = connect.define<Partenaire>('__tbl_ecom_partenaires', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    nom: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    type: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    email: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    phone: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    description: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
    id_responsable: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    statut: {
        type: DataTypes.ENUM('en_attente', 'active', 'rejetee', 'inactive'),
        allowNull: false,
        defaultValue: 'en_attente'
    },
    motif_rejet: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    demande_par: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
}, { paranoid: true, timestamps: true });
