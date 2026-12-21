/**
 * Migration manuelle : trajets et tarifs des transporteurs partenaires
 * (model.transporteurs.ts, controller.transporteurs.ts demande()).
 * Ajoute à __tbl_ecom_transporteurs :
 *   - contact_nom : personne à contacter chez le transporteur ;
 *   - trajets     : trajets proposés et prix par kg ou par sac (JSON).
 *
 * Usage (développement) :
 *   node migrate-transporteurs-trajets.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-transporteurs-trajets.js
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

const TABLE = '__tbl_ecom_transporteurs';
const COLONNES = [
    ['contact_nom', 'VARCHAR(120) NULL AFTER `phone`'],
    ['trajets', 'TEXT NULL AFTER `description`'],
];

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [nom, definition] of COLONNES) {
        const [existe] = await connection.execute(
            'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [DB_NAME, TABLE, nom]
        );
        if (existe.length) {
            console.log(`--  : ${TABLE}.${nom} existe déjà`);
            continue;
        }
        await connection.execute(`ALTER TABLE \`${TABLE}\` ADD COLUMN \`${nom}\` ${definition}`);
        console.log(`OK  : ${TABLE}.${nom} ajoutée`);
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
