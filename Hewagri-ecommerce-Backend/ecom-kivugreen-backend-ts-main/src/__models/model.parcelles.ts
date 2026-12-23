import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'
import { IParcelles, IUsers } from '__enums/enum.interfacemodels';
import { Users } from './model.users';
import { now } from '../__helpers/helper.moment';

export interface Parcelle extends Model<IParcelles>, IParcelles { }

export const Parcelles = connect.define<Parcelle>('__tbl_ecom_parcelles', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: true,
    },
    // Plot code (e.g., PAR-001, PAR-002)
    code_parcelle: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    // Surface en hectares : MESURÉE (calculée par le serveur depuis
    // gps_polygone, helper.parcellesgeo.ts) quand mode_mesure = 'polygone',
    // sinon déclarée.
    superficie_ha: {
        type: DataTypes.DECIMAL(12, 4),
        allowNull: false,
    },
    // Surface annoncée par l'agriculteur (facultatif, pour comparaison).
    superficie_declaree_ha: {
        type: DataTypes.DECIMAL(12, 4),
        allowNull: true,
    },
    // 'polygone' (contour relevé en marchant) ou 'declaratif'.
    mode_mesure: {
        type: DataTypes.STRING(15),
        allowNull: false,
        defaultValue: 'declaratif',
    },
    // Address/Location description
    adresse: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Crop type (from predefined list + free text)
    culture: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Custom crop if not in list
    culture_libre: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // GPS Coordinates (optional)
    gps_latitude: {
        type: DataTypes.DECIMAL(10, 8),
        allowNull: true,
    },
    gps_longitude: {
        type: DataTypes.DECIMAL(11, 8),
        allowNull: true,
    },
    // GPS accuracy in meters
    gps_accuracy: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: true,
    },
    // GPS capture timestamp
    gps_captured_at: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    // Contour : sommets [lat, lng] (JSON), dans l'ordre du parcours.
    gps_polygone: {
        type: DataTypes.TEXT('medium'),
        allowNull: true,
    },
    perimetre_m: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true,
    },
    gps_nb_points: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Précision GPS moyenne des points relevés, en mètres.
    gps_precision_moy: {
        type: DataTypes.DECIMAL(8, 2),
        allowNull: true,
    },
    // Client UUID for offline idempotence
    client_uuid: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
    },
    // Agriculture type: saisonniere, perenne, maraichere, elevage, mixte
    type_agriculture: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Observed yield (kg/ha or tons/ha)
    rendement_observe: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: true,
    },
    // Yield unit: kg/ha, t/ha
    unite_rendement: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'kg/ha'
    },
    // Land tenure: proprietaire, locataire, metayage, concession, domaine_public
    tenure_fonciere: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Season: A, B, C (or 2024A, 2024B, etc.)
    campagne: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    // Year
    annee: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Status: active, en_jachere, abandonnee, vendue
    statut: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'active'
    },
    // Owner/Manager user ID
    id_user: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: Users,
            key: 'id'
        }
    },
    // Cooperative ID (optional)
    id_cooperative: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Province/Territoire/Village for the plot (can differ from user's)
    idprovince: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idterritoire: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    idvillage: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
    // Additional observations
    observations: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    },
    updatedAt: {
        type: DataTypes.DATE,
        defaultValue: new Date() || now({ options: {} }),
        allowNull: true
    }
}, {
    paranoid: false,
    timestamps: true,
    indexes: [
        {
            unique: true,
            fields: ['code_parcelle']
        },
        {
            fields: ['id_user']
        },
        {
            fields: ['id_cooperative']
        }
    ]
});

// Parcelles.sync({ alter: true })
//     .then(() => {
//         console.log('=======> Created done `table Parcelles` ');
//     })
//     .catch((error: any) => {
//         console.error('Une erreur s\'est produite lors de la création de la table :', error);
//     });
