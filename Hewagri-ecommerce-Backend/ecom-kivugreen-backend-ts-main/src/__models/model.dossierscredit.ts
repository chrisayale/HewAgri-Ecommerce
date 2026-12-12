import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Traçabilité des dossiers de crédit générés (voir controller.dossierscredit.ts
 * genererDossierMembre/Cooperative) : une ligne PAR GÉNÉRATION (pas par
 * référence - un même dossier peut être régénéré, ex. dans un autre format,
 * ce qui crée une nouvelle ligne). Sert de base à l'endpoint public de
 * vérification (reference+empreinte) consulté par la banque via le QR code
 * du PDF, SANS exposer les données financières complètes du dossier.
 */
export interface IDossierCredit {
    id?: number
    reference: string
    type: 'membre' | 'cooperative'
    id_membre?: number | null
    id_cooperative?: number | null
    empreinte: string
    score?: number | null
    classe?: string | null
    format: 'pdf' | 'html' | 'json'
    genere_par?: number | null
    createdAt?: Date
}

export interface DossierCredit extends Model<IDossierCredit>, IDossierCredit { }

export const DossiersCredit = connect.define<DossierCredit>('__tbl_ecom_dossierscredit', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    reference: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    type: {
        type: DataTypes.ENUM('membre', 'cooperative'),
        allowNull: false,
    },
    id_membre: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    empreinte: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    score: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    classe: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    format: {
        type: DataTypes.ENUM('pdf', 'html', 'json'),
        allowNull: false,
    },
    genere_par: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: () => new Date(),
        allowNull: true,
    },
}, {
    paranoid: false,
    timestamps: false,
    freezeTableName: true,
    indexes: [
        { fields: ['reference'] },
    ],
});
