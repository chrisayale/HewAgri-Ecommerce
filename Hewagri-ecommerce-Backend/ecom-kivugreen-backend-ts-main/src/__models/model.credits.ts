import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { ICategorie, IConfigs, ICredits } from '../__enums/enum.interfacemodels';
import { now } from '../__helpers/helper.moment';

export interface Credit extends Model<ICredits>, ICredits { }

export const Credits = connect.define<Credit>('__tbl_ecom_credits', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    id_cooperative: DataTypes.INTEGER,
    createdat: DataTypes.DATE,
    id_user: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null
    },
    type_credit: {
        type: DataTypes.ENUM('cooperative', 'member'),
        allowNull: false,
        defaultValue: 'member'
    },
    montant: DataTypes.FLOAT,
    currency: DataTypes.STRING,
    motif: DataTypes.STRING,
    // Motifs structurés (codes de helper.creditmotifs.ts, + 'autre') ; `motif`
    // reste la version lisible (objet du dossier de crédit).
    motifs: { type: DataTypes.JSON, allowNull: true, defaultValue: null },
    motif_autre: { type: DataTypes.STRING(200), allowNull: true },
    // Garantie proposée : null = question non posée (anciennes demandes).
    a_garantie: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: null },
    garanties: { type: DataTypes.JSON, allowNull: true, defaultValue: null },
    validated_by_bank: {
        defaultValue: 0,
        type: DataTypes.INTEGER,
    },
    status: {
        type: DataTypes.INTEGER, // 1: Validated, 2: En examen, 3: rejetée, 0: en attente
        allowNull: true,
        defaultValue: 0
    },
    periode_remboursement: {
        type: DataTypes.FLOAT, // in month
        allowNull: false
    },
    // Saison agricole (campagne A/B/C) + année - même convention que
    // Stocks.campagne/Stocks.annee (helper.creditrequest.ts). Optionnel :
    // une demande de crédit coopérative peut ne viser aucune saison précise.
    campagne: {
        type: DataTypes.STRING,
        allowNull: true
    },
    annee: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    // Ciblage bancaire de l'alerte (voir helper.creditrequest.ts
    // estVisiblePourBanque()) : NULL/[] = toutes les banques partenaires,
    // sinon uniquement les banques dont l'id figure dans ce tableau.
    banques_cibles: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: null
    },
    created_at: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    },

    // --- Historique de remboursement -------------------------------------
    // Distinct de `status` ci-dessus (qui ne décrit que le workflow
    // d'approbation : en attente/validé/en examen/rejeté). Ces champs
    // décrivent ce qui se passe APRÈS validation : le crédit est-il
    // remboursé, en cours, ou en défaut - c'est le critère le plus lourd
    // (30 %) du modèle de score dans kivugreen_rapport_credit, qui n'avait
    // aucune donnée pour l'alimenter avant.
    statut_remboursement: {
        type: DataTypes.ENUM('en_cours', 'solde', 'defaut'),
        allowNull: true,
        defaultValue: null // null tant que le crédit n'est pas validé
    },
    date_validation: {
        // Date à laquelle la banque (type_credit='cooperative') ou la
        // coopérative (type_credit='member') a validé la demande - ancre le
        // calcul de date_echeance. Distinct de created_at (date de la demande).
        type: DataTypes.DATE,
        allowNull: true
    },
    date_echeance: {
        // Calculée automatiquement à la validation : date_validation + periode_remboursement mois.
        type: DataTypes.DATE,
        allowNull: true
    },
    date_remboursement_effectif: {
        // Renseignée quand statut_remboursement passe à 'solde'.
        type: DataTypes.DATE,
        allowNull: true
    },
    retard_max_jours: {
        // Retard maximal observé sur ce crédit, en jours. Monotone croissant
        // (ne diminue jamais) - voir controller.credits.updateRemboursement.
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    // Instantané du cash flow (et du DSCR) calculé par le moteur AU MOMENT
    // de la demande (voir helper.cashflowengine.ts, controller.credits.ts
    // add()) - jamais recalculé après coup, pour traçabilité/antifraude :
    // permet de comparer la situation déclarée à la demande avec la
    // situation actualisée affichée côté banque (controller.banks.ts
    // scanQr()/controller.cooperatives.ts dashboard()).
    cashflow_snapshot: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    dscr_snapshot: {
        type: DataTypes.FLOAT,
        allowNull: true,
    }

}, { paranoid: true, timestamps: false, freezeTableName: true });

// Credits.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Cerated done `table Credits` ');
//     })
//     .catch((error) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
