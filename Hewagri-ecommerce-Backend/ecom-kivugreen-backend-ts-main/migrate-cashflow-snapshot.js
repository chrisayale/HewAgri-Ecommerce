/**
 * Moteur de cash flow (agriculteur multi-coopératives / coopérative) - voir
 * helper.cashflowengine.ts, controller.banks.ts scanQr(),
 * controller.cooperatives.ts dashboard(). Ajoute l'instantané cash flow/
 * DSCR pris AU MOMENT de la demande de crédit (controller.credits.ts
 * add()) - traçabilité/antifraude. Même convention que les migrations
 * précédentes (pas d'outil de migration formel).
 *
 * Usage (développement) :
 *   node migrate-cashflow-snapshot.js
 *
 * Sûr à relancer plusieurs fois. Les crédits déjà en base restent avec
 * cashflow_snapshot/dscr_snapshot=NULL (jamais de snapshot rétrofabriqué).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `cashflow_snapshot` TEXT NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `dscr_snapshot` FLOAT NULL",
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });

    for (const sql of STATEMENTS) {
        try {
            await connection.execute(sql);
            console.log('OK  ', sql.split('\n')[0]);
        } catch (e) {
            console.log('SKIP', sql.split('\n')[0], '->', e.message);
        }
    }

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
