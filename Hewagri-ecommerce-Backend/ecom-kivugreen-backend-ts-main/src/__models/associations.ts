import { Users } from './model.users';
import { Roles } from './model.roles';
import { Hasroles } from './model.hasroles';
import { Provinces } from './model.provinces';
import { Territoires } from './model.territoires';
import { Villages } from './model.villages';
import { Banks } from './model.banks';
import { Partenaires } from './model.partenaires';
import { Transporteurs } from './model.transporteurs';
import { Cooperatives } from './model.cooperatives';
import { Extras } from './model.extras';
import { Hasmembers } from './model.hasmembers';
import { Parcelles } from './model.parcelles';
import { Pays } from './model.pays';
import { Chefferies } from './model.chefferies';
import { Groupements } from './model.groupements';

// Définition unique des associations au démarrage de l'application
export function initAssociations() {
    // Users <-> Roles (Many-to-Many via Hasroles)
    Users.belongsToMany(Roles, {
        through: Hasroles,
        foreignKey: 'TblEcomUserId',
        otherKey: 'TblEcomRoleId'
    });
    Roles.belongsToMany(Users, {
        through: Hasroles,
        foreignKey: 'TblEcomRoleId',
        otherKey: 'TblEcomUserId'
    });

    // Pays -> Provinces
    Pays.hasMany(Provinces, { foreignKey: 'idpays', as: 'provinces' });
    Provinces.belongsTo(Pays, { foreignKey: 'idpays', as: 'pays' });

    // Provinces -> Territoires
    Provinces.hasMany(Territoires, { foreignKey: 'idprovince', as: 'territoires' });
    Territoires.belongsTo(Provinces, { foreignKey: 'idprovince', as: 'province' });

    // Territoires -> Chefferies/Secteurs
    Territoires.hasMany(Chefferies, { foreignKey: 'idterritoire', as: 'chefferies' });
    Chefferies.belongsTo(Territoires, { foreignKey: 'idterritoire', as: 'territoire' });

    // Chefferies -> Groupements
    Chefferies.hasMany(Groupements, { foreignKey: 'idchefferie', as: 'groupements' });
    Groupements.belongsTo(Chefferies, { foreignKey: 'idchefferie', as: 'chefferie' });

    // Groupements -> Villages
    Groupements.hasMany(Villages, { foreignKey: 'idgroupement', as: 'villages' });
    Villages.belongsTo(Groupements, { foreignKey: 'idgroupement', as: 'groupementRef' });

    // Territoires -> Villages (direct)
    Territoires.hasMany(Villages, { foreignKey: 'idterritoire', as: 'villagesDirect' });
    Villages.belongsTo(Territoires, { foreignKey: 'idterritoire', as: 'territoireDirect' });

    // Provinces -> Villages (direct)
    Provinces.hasMany(Villages, { foreignKey: 'idprovince', as: 'villagesDirectProv' });
    Villages.belongsTo(Provinces, { foreignKey: 'idprovince', as: 'provinceDirect' });

    // Users -> Pays
    Users.belongsTo(Pays, { foreignKey: 'idpays', as: 'pays' });

    // Users -> Provinces
    Users.belongsTo(Provinces, { foreignKey: 'idprovince', as: 'province' });
    Provinces.hasMany(Users, { foreignKey: 'idprovince' });

    // Users -> Territoires
    Users.belongsTo(Territoires, { foreignKey: 'idterritoire', as: 'territoire' });
    Territoires.hasMany(Users, { foreignKey: 'idterritoire' });

    // Users -> Chefferies
    Users.belongsTo(Chefferies, { foreignKey: 'idchefferie', as: 'chefferie' });

    // Users -> Groupements
    Users.belongsTo(Groupements, { foreignKey: 'idgroupement', as: 'groupement' });

    // Users -> Villages
    Users.belongsTo(Villages, { foreignKey: 'idvillage', as: 'village' });
    Villages.hasMany(Users, { foreignKey: 'idvillage' });

    // Users -> Banks
    Users.hasOne(Banks, { foreignKey: 'id_responsable', as: 'bank' });
    Banks.belongsTo(Users, { foreignKey: 'id_responsable' });

    // Users -> Partenaires (compte de connexion optionnel, voir model.partenaires.ts)
    Users.hasOne(Partenaires, { foreignKey: 'id_responsable', as: 'partenaire' });
    Partenaires.belongsTo(Users, { foreignKey: 'id_responsable' });

    // Users -> Transporteurs (compte de connexion, voir model.transporteurs.ts)
    Users.hasOne(Transporteurs, { foreignKey: 'id_responsable', as: 'transporteur' });
    Transporteurs.belongsTo(Users, { foreignKey: 'id_responsable' });

    // Users -> Cooperatives (via id_responsable)
    Users.hasOne(Cooperatives, { foreignKey: 'id_responsable', as: 'cooperative' });
    Cooperatives.belongsTo(Users, { foreignKey: 'id_responsable' });

    // Users -> Extras
    Users.hasOne(Extras, { foreignKey: 'id_user', as: 'extra' });
    Extras.belongsTo(Users, { foreignKey: 'id_user' });

    // Users -> Hasmembers
    Users.hasMany(Hasmembers, { foreignKey: 'TblEcomUserId', as: 'memberships' });
    Hasmembers.belongsTo(Users, { foreignKey: 'TblEcomUserId' });

    // Users -> Parcelles (One-to-Many)
    Users.hasMany(Parcelles, { foreignKey: 'id_user', as: 'parcelles' });
    Parcelles.belongsTo(Users, { foreignKey: 'id_user', as: 'user' });

    // Parcelles -> Pays
    Parcelles.belongsTo(Pays, { foreignKey: 'idpays', as: 'pays' });

    // Parcelles -> Provinces
    Parcelles.belongsTo(Provinces, { foreignKey: 'idprovince', as: 'province' });
    Provinces.hasMany(Parcelles, { foreignKey: 'idprovince' });

    // Parcelles -> Territoires
    Parcelles.belongsTo(Territoires, { foreignKey: 'idterritoire', as: 'territoire' });
    Territoires.hasMany(Parcelles, { foreignKey: 'idterritoire' });

    // Parcelles -> Chefferies
    Parcelles.belongsTo(Chefferies, { foreignKey: 'idchefferie', as: 'chefferie' });

    // Parcelles -> Groupements
    Parcelles.belongsTo(Groupements, { foreignKey: 'idgroupement', as: 'groupement' });

    // Parcelles -> Villages
    Parcelles.belongsTo(Villages, { foreignKey: 'idvillage', as: 'village' });
    Villages.hasMany(Parcelles, { foreignKey: 'idvillage' });

    console.log('✅ Associations initialized');
}
