/**
 * Migration manuelle : agriculteur sans téléphone personnel (voir
 * model.users.ts, controller.users.ts register()) - a_telephone,
 * lien_proche, lien_proche_autre, nom_proche, telephone_proche. Ce projet
 * n'a pas d'outil de migration (SYNC_MODELS=false en prod).
 *
 * Usage : node migrate-membre-telephone-proche.js
 * Sûr à relancer plusieurs fois (ignore "colonne déjà existante").
 *
 * Rétrocompatibilité : tous les comptes existants passent à
 * a_telephone=1 (ils ont déjà un `phone` personnel renseigné dans
 * l'immense majorité des cas - comportement par défaut inchangé).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `a_telephone` TINYINT(1) NOT NULL DEFAULT 1",
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `lien_proche` VARCHAR(50) NULL",
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `lien_proche_autre` VARCHAR(100) NULL",
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `nom_proche` VARCHAR(150) NULL",
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `telephone_proche` VARCHAR(30) NULL",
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
