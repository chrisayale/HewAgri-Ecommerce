/**
 * Migration manuelle - enrôlement d'un membre (POS) : adresse précise /
 * lieu-dit (model.users.ts adresse_lieu_dit). Les colonnes idpays,
 * idchefferie, idgroupement existent déjà ; les photos KYC vont dans
 * __tbl_ecom_extras (photo_kyc, photo_carte_identite - colonnes déjà là).
 * Même convention que migrate-cooperative-formalisation.js (pas d'outil de
 * migration, SYNC_MODELS=false en prod).
 *
 * Usage (développement) :  node migrate-membre-localisation-kyc.js
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-membre-localisation-kyc.js
 *
 * Sûr à relancer : chaque ALTER ignore l'erreur "colonne déjà existante".
 * Les membres déjà en base gardent adresse_lieu_dit=NULL (rien rétrofabriqué).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `adresse_lieu_dit` VARCHAR(255) NULL",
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
