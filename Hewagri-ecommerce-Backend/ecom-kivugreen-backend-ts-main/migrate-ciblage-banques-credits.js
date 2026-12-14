/**
 * Migration manuelle pour le ciblage bancaire des demandes de crédit - voir
 * model.credits.ts (banques_cibles) et helper.creditrequest.ts
 * (normaliserBanquesCibles/estVisiblePourBanque). Même convention que
 * migrate-cooperative-finance.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-ciblage-banques-credits.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-ciblage-banques-credits.js
 *
 * Sûr à relancer plusieurs fois : l'ALTER ignore juste l'erreur
 * "colonne déjà existante". Les crédits déjà en base restent avec
 * banques_cibles=NULL (toutes les banques partenaires), jamais de
 * ciblage rétrofabriqué sur l'historique.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `banques_cibles` JSON NULL",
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
