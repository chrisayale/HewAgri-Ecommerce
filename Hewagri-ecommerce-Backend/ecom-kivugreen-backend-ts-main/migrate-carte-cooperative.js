/**
 * Migration manuelle pour la carte coopérative PVC (prix dédié + achat/
 * validité 1 an) - voir model.configs.ts et model.cooperatives.ts. Même
 * convention que migrate-cooperative-finance.js : ce projet n'a pas d'outil
 * de migration (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-carte-cooperative.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-carte-cooperative.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER ignore juste l'erreur
 * "colonne déjà existante".
 *
 * Pas de nouvelle colonne "carte"/QR dédiée : le QR de la carte coopérative
 * réutilise __tbl_ecom_cooperatives.num_enregistrement, déjà unique et
 * généré à la création (voir controller.cooperatives.ts add()/demande()).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `prix_carte_cooperative` FLOAT NULL DEFAULT 15000",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `date_achat_carte` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `date_expiration_carte` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `statut_paiement_carte` VARCHAR(255) NOT NULL DEFAULT 'non_commandee'",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `reference_paiement_carte` VARCHAR(255) NULL",
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });

    for (const sql of ALTER_COLONNES) {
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
