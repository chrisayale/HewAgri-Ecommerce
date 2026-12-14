import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ITransporteur } from '../__enums/enum.interfacemodels';

export interface Transporteur extends Model<ITransporteur>, ITransporteur { }

/**
 * Transporteur partenaire - même cycle demande -> validation que les
 * banques (model.banks.ts) : compte de connexion (PIN + SMS) créé par le
 * super_admin à la validation (voir controller.transporteurs.ts).
 */
export const Transporteurs = connect.define<Transporteur>('__tbl_ecom_transporteurs', {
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
