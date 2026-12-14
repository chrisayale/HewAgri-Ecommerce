import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IDepenseProduction } from '__enums/enum.interfacemodels';
import { Users } from './model.users';
import { Cooperatives } from './model.cooperatives';
import { now } from '../__helpers/helper.moment';

export interface DepenseProduction extends Model<IDepenseProduction>, IDepenseProduction { }

/**
 * Dépense de production d'un agriculteur pour une saison/année donnée
 * (voir helper.cashflowsaison.ts POSTES_DEPENSE) - saisie depuis l'espace
 * agriculteur E-commerce ou le POS (controller.depensesproduction.ts).
 * Isolée par id_cooperative (multi-appartenance : une dépense est toujours
 * déclarée pour LA coopérative active à ce moment, jamais ambiguë).
 */
export const DepensesProduction = connect.define<DepenseProduction>('__tbl_ecom_depensesproduction', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    poste: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    montant: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    currency: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'CDF',
    },
    campagne: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    annee: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    description: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    TblEcomUserId: {
        type: DataTypes.INTEGER,
        references: { model: Users, key: 'id' },
    },
    TblEcomCooperativeId: {
        type: DataTypes.INTEGER,
        references: { model: Cooperatives, key: 'id' },
    },
    createdby: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true,
    },
}, { paranoid: false, timestamps: true });
