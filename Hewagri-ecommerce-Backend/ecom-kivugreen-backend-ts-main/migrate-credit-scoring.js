/**
 * Migration manuelle pour le travail "credit-scoring" de cette session -
 * ce projet n'a pas d'outil de migration (SYNC_MODELS=false en prod, voir
 * .env.production.example), donc les colonnes/table ajoutées dans les
 * modèles Sequelize ci-dessous n'existeront JAMAIS en base sans ce script
 * (même convention idempotente que add_columns.js déjà dans ce dossier).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-credit-scoring.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-credit-scoring.js
 *
 * Sûr à relancer plusieurs fois : chaque instruction est indépendante et
 * ignore juste l'erreur "colonne/table déjà existante".
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    // --- Credits : historique de remboursement (model.credits.ts) ---
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `statut_remboursement` ENUM('en_cours','solde','defaut') NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `date_validation` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `date_echeance` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `date_remboursement_effectif` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_credits` ADD COLUMN `retard_max_jours` INT NULL DEFAULT 0",

    // --- Historiquesmembersstocks : prix réel à la date de livraison (model.histories.ts) ---
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `prix_unitaire` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `currency` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `montant_cdf` FLOAT NULL",
];

const CREATE_TABLES = [
    // --- DossiersCredit : trace de génération (model.dossierscredit.ts) ---
    `CREATE TABLE \`__tbl_ecom_dossierscredit\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`reference\` VARCHAR(255) NOT NULL,
        \`type\` ENUM('membre','cooperative') NOT NULL,
        \`id_membre\` INT NULL,
        \`id_cooperative\` INT NULL,
        \`empreinte\` VARCHAR(255) NOT NULL,
        \`score\` INT NULL,
        \`classe\` VARCHAR(255) NULL,
        \`format\` ENUM('pdf','html','json') NOT NULL,
        \`genere_par\` INT NULL,
        \`createdAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`idx_dossierscredit_reference\` (\`reference\`)
    )`,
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
    for (const sql of CREATE_TABLES) {
        try {
            await connection.execute(sql);
            console.log('OK   CREATE TABLE __tbl_ecom_dossierscredit');
        } catch (e) {
            console.log('SKIP CREATE TABLE __tbl_ecom_dossierscredit ->', e.message);
        }
    }

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
