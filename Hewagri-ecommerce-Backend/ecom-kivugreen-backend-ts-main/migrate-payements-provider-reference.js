/**
 * Alignement sur l'intégration FlexPay mise à jour (voir bus-booking-platform
 * internal/payments/db.go) : capture de la référence opérateur Mobile Money
 * (`provider_reference`) renvoyée par le callback FlexPay, distincte de
 * `reference` (orderNumber FlexPay) et `realref` (référence marchande) - voir
 * controller.payements.ts webhookFlexPay().
 *
 * Usage (développement) :
 *   node migrate-payements-provider-reference.js
 *
 * Sûr à relancer plusieurs fois.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_payements` ADD COLUMN `provider_reference` VARCHAR(255) NULL",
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
