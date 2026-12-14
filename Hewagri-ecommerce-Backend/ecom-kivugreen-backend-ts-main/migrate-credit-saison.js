/**
 * Migration manuelle : saison (campagne A/B/C) + année sur les demandes de
 * crédit (voir model.credits.ts) - même convention que Stocks.campagne/
 * Stocks.annee (migrate-stock-saison-fifo.js). Ce projet n'a pas d'outil de
 * migration (SYNC_MODELS=false en prod).
 *
 * Usage : node migrate-credit-saison.js
 * Sûr à relancer plusieurs fois (ignore "colonne déjà existante").
 *
 * Rétrocompatibilité : les crédits existants restent avec campagne/annee
 * NULL (aucune saison rétrofabriquée pour l'historique).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `campagne` VARCHAR(5) NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `annee` INT NULL",
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });

    for (const sql of ALTER_COLONNES) {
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
