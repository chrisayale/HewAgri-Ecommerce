import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IReversement } from '../__enums/enum.interfacemodels';

export interface Reversement extends Model<IReversement>, IReversement { }

/**
 * Règlement/reversement KivuGreen-HewAgri -> Coopérative (voir
 * controller.reversements.ts, helper.reversement.ts) - distinct du
 * paiement CLIENT -> KivuGreen (model.payements.ts) : ici c'est la
 * plateforme qui reverse à la coopérative le net déjà retenu sur ses
 * ventes (Commandes.montant_net_cooperative), par API (FlexPay) ou
 * manuellement (preuve obligatoire).
 */
export const Reversements = connect.define<Reversement>('__tbl_ecom_reversements', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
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
    mode: {
        type: DataTypes.ENUM('automatique_api', 'manuel'),
        allowNull: false,
    },
    operateur: {
        type: DataTypes.ENUM('M-Pesa', 'Airtel Money', 'Orange Money', 'Afrimoney', 'Banque'),
        allowNull: false,
    },
    // Unique : un même numéro de transaction Mobile Money/banque ne peut
    // jamais être enregistré deux fois (voir helper.reversement.ts
    // validerReversementManuel()).
    numero_transaction: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    capture_ecran_url: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    statut: {
        type: DataTypes.ENUM('en_attente', 'reussi', 'echoue'),
        allowNull: false,
        defaultValue: 'en_attente',
    },
    motif_echec: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    createdby: DataTypes.INTEGER,
}, { paranoid: true, timestamps: true });
