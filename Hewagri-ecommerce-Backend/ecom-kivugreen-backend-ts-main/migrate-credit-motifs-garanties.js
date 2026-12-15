/**
 * Demande de crédit agricole : motifs multiples (référentiel + « autre ») et
 * garanties proposées - voir helper.creditmotifs.ts, controller.credits.ts
 * add() et controller.dossierscredit.ts (objet + garanties du dossier).
 *
 * Usage (développement) :
 *   node migrate-credit-motifs-garanties.js
 *
 * Sûr à relancer plusieurs fois. Les crédits existants gardent leur `motif`
 * texte ; a_garantie reste NULL (question jamais posée).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `motifs` JSON NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `motif_autre` VARCHAR(200) NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `a_garantie` TINYINT(1) NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `garanties` JSON NULL",
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });
    for (const sql of STATEMENTS) {
        try {
            await connection.execute(sql);
            console.log('OK  ', sql);
        } catch (e) {
            console.log('SKIP', sql, '->', e.message);
        }
    }
    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
