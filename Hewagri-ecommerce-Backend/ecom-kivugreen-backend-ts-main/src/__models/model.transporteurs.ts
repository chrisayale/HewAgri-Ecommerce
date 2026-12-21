import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ITransporteur } from '../__enums/enum.interfacemodels';
import { lireTrajets } from '../__helpers/helper.partenaires';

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
    // Personne à contacter chez le transporteur (facultatif).
    contact_nom: {
        type: DataTypes.STRING(120),
        allowNull: true,
    },
    // Trajets proposés et prix (par kg ou par sac), JSON en texte :
    // [{ depart, arrivee, prix, unite: 'kg'|'sac', devise: 'USD'|'CDF' }].
    trajets: {
        type: DataTypes.TEXT,
        allowNull: true,
        get(this: any) { return lireTrajets(this.getDataValue('trajets')) },
        set(this: any, v: any) { this.setDataValue('trajets', v == null ? null : (typeof v === 'string' ? v : JSON.stringify(v))) },
    },
}, { paranoid: true, timestamps: true });
