/**
 * Migration manuelle pour la gestion à deux niveaux des paiements - voir
 * model.commandes.ts (ventilation commission KivuGreen/net coopérative),
 * model.configs.ts (reversement_api_actif) et model.reversements.ts
 * (nouvelle table). Même convention que migrate-cooperative-finance.js :
 * ce projet n'a pas d'outil de migration (SYNC_MODELS=false en prod, voir
 * .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-reversements-cooperatives.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-reversements-cooperatives.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER/CREATE ignore juste l'erreur
 * "colonne/table déjà existante". Les commandes déjà en base restent avec
 * montant_commission_kivugreen/montant_net_cooperative=NULL (jamais de
 * ventilation rétrofabriquée sur l'historique).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `taux_commission_kivugreen_applique` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `montant_commission_kivugreen` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `montant_net_cooperative` FLOAT NULL",

    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `reversement_api_actif` TINYINT(1) NULL DEFAULT 0",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_reversements\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`id_cooperative\` INT NOT NULL,
        \`montant\` FLOAT NOT NULL,
        \`currency\` VARCHAR(10) NOT NULL DEFAULT 'CDF',
        \`mode\` ENUM('automatique_api','manuel') NOT NULL,
        \`operateur\` ENUM('M-Pesa','Airtel Money','Orange Money','Afrimoney','Banque') NOT NULL,
        \`numero_transaction\` VARCHAR(255) NOT NULL,
        \`capture_ecran_url\` VARCHAR(255) NULL,
        \`statut\` ENUM('en_attente','reussi','echoue') NOT NULL DEFAULT 'en_attente',
        \`motif_echec\` VARCHAR(255) NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_reversement_numero_transaction\` (\`numero_transaction\`),
        KEY \`idx_reversement_cooperative\` (\`id_cooperative\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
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
