/**
 * Migration manuelle : transport par trajets (helper.trajets.ts).
 *   - __tbl_ecom_cooperatives.centre_collecte_ville   : lieu de départ des produits (POS) ;
 *   - __tbl_ecom_cooperatives.centre_collecte_adresse : adresse du centre de collecte ;
 *   - __tbl_ecom_typelivraisons.unite_tarif           : prix d'un service au forfait, au kg ou au sac.
 *
 * À passer AVANT de déployer le code qui lit ces colonnes. Ajouter des
 * colonnes facultatives ne gêne pas l'ancien code.
 *
 * Usage (développement) :
 *   node migrate-trajets-collecte.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-trajets-collecte.js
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
    ['__tbl_ecom_cooperatives', 'centre_collecte_ville', 'VARCHAR(120) NULL'],
    ['__tbl_ecom_cooperatives', 'centre_collecte_adresse', 'VARCHAR(255) NULL'],
    ['__tbl_ecom_typelivraisons', 'unite_tarif', "VARCHAR(10) NULL DEFAULT 'forfait'"],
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
