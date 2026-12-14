import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IPaiementAdhesion } from '__enums/enum.interfacemodels';
import { Users } from './model.users';
import { Cooperatives } from './model.cooperatives';
import { now } from '../__helpers/helper.moment';

export interface PaiementAdhesion extends Model<IPaiementAdhesion>, IPaiementAdhesion { }

// Trace chaque paiement de frais d'adhésion d'un membre, pour une période
// donnée (voir model.cooperatives.ts frais_adhesion_*) - permet de calculer
// "membres à jour vs en attente" et le total encaissé par période dans le
// mini-dashboard coopérative (controller.cooperatives.ts dashboard()).
export const PaiementsAdhesion = connect.define<PaiementAdhesion>('__tbl_ecom_paiementsadhesion', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    montant: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    // Libellé de la période couverte par ce paiement (ex. '2026', '2026-A',
    // '2026-03', 'unique') - comparé à Cooperatives.frais_adhesion_periode_actuelle.
    periode: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    date_paiement: {
        type: DataTypes.DATEONLY,
        allowNull: true,
    },
    TblEcomUserId: {
        type: DataTypes.INTEGER,
        references: {
            model: Users,
            key: 'id'
        }
    },
    TblEcomCooperativeId: {
        type: DataTypes.INTEGER,
        references: {
            model: Cooperatives,
            key: 'id'
        }
    },
    createdby: DataTypes.INTEGER,
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: false,
    timestamps: true,
    freezeTableName: true,
});
