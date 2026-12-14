/**
 * Migration manuelle pour le snapshot des déductions (commission
 * KivuGreen-HewAgri + commission coopérative) sur chaque ligne
 * d'historique d'approvisionnement (voir model.histories.ts et
 * helper.deductionsapprovisionnement.ts) - même convention que
 * migrate-cooperative-finance.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-approvisionnement-deductions.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-approvisionnement-deductions.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER ignore juste l'erreur
 * "colonne déjà existante".
 *
 * IMPORTANT : les lignes déjà en base restent avec ces 3 colonnes à NULL -
 * aucune déduction rétrofabriquée pour l'historique (les taux appliqués à
 * l'époque ne sont pas connus avec certitude).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `montant_commission_kivugreen` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `montant_commission_cooperative` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `montant_net_producteur` FLOAT NULL",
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
