/**
 * Migration manuelle : mode maintenance du site public (e-commerce), activé
 * et désactivé dans l'administration (Plateforme > Maintenance du site) -
 * voir controller.configs.ts maintenance() / modifierMaintenance().
 *   - __tbl_ecom_configs.maintenance_active  : maintenance en cours (0/1) ;
 *   - __tbl_ecom_configs.maintenance_titre   : titre affiché aux visiteurs ;
 *   - __tbl_ecom_configs.maintenance_message : message affiché aux visiteurs ;
 *   - __tbl_ecom_configs.maintenance_fin     : retour prévu (facultatif) ;
 *   - __tbl_ecom_configs.maintenance_depuis  : date d'activation.
 *
 * À passer AVANT de déployer le code qui lit ces colonnes (GET
 * /configurations/get les lit aussi). Ajouter des colonnes facultatives ne
 * gêne pas l'ancien code.
 *
 * Usage (développement) :
 *   node migrate-maintenance.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-maintenance.js
 *
 * Sûr à relancer : chaque colonne n'est ajoutée que si elle manque.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const COLONNES = [
    ['__tbl_ecom_configs', 'maintenance_active', 'TINYINT(1) NULL DEFAULT 0'],
    ['__tbl_ecom_configs', 'maintenance_titre', 'VARCHAR(120) NULL'],
    ['__tbl_ecom_configs', 'maintenance_message', 'TEXT NULL'],
    ['__tbl_ecom_configs', 'maintenance_fin', 'DATETIME NULL'],
    ['__tbl_ecom_configs', 'maintenance_depuis', 'DATETIME NULL'],
];

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, nom, definition] of COLONNES) {
        const [tableExiste] = await connection.execute(
            'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]
        );
        if (!tableExiste.length) {
            console.log(`--  : table ${table} absente, colonne ${nom} ignorée`);
            continue;
        }
        const [existe] = await connection.execute(
            'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [DB_NAME, table, nom]
        );
        if (existe.length) {
            console.log(`--  : ${table}.${nom} existe déjà`);
            continue;
        }
        await connection.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${nom}\` ${definition}`);
        console.log(`OK  : ${table}.${nom} ajoutée`);
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
