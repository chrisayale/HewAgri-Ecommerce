/**
 * Système antifraude/traçabilité (journal d'audit), journalisation
 * centralisée des SMS, et livraison finale au client (entrepôt/proximité/
 * domicile) - voir model.auditlogs.ts, model.smslogs.ts, model.livraisons.ts,
 * helper.auditlog.ts, helper.livraison.ts. Même convention que les
 * migrations précédentes (pas d'outil de migration formel).
 *
 * Usage (développement) :
 *   node migrate-audit-sms-livraisons.js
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
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `prix_livraison_entrepot` FLOAT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `prix_livraison_proximite` FLOAT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `prix_livraison_domicile` FLOAT NULL DEFAULT 0",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_auditlogs\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`entite\` VARCHAR(255) NOT NULL,
        \`id_entite\` INT NULL,
        \`action\` VARCHAR(255) NOT NULL,
        \`acteur_id\` INT NULL,
        \`role_acteur\` VARCHAR(255) NULL,
        \`valeurs_avant\` TEXT NULL,
        \`valeurs_apres\` TEXT NULL,
        \`justification\` VARCHAR(255) NULL,
        \`contexte\` VARCHAR(255) NULL,
        \`createdAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_auditlog_entite\` (\`entite\`, \`id_entite\`),
        KEY \`idx_auditlog_acteur\` (\`acteur_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_smslogs\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`telephone\` VARCHAR(255) NOT NULL,
        \`contenu\` TEXT NOT NULL,
        \`contexte\` VARCHAR(255) NULL,
        \`statut_envoi\` ENUM('succes','echec') NOT NULL,
        \`code_erreur\` VARCHAR(255) NULL,
        \`reference_liee\` VARCHAR(255) NULL,
        \`createdAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_smslog_telephone\` (\`telephone\`),
        KEY \`idx_smslog_reference\` (\`reference_liee\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_livraisons\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`transaction\` VARCHAR(255) NOT NULL,
        \`mode\` ENUM('entrepot','proximite','domicile') NOT NULL,
        \`prix_livraison\` FLOAT NOT NULL DEFAULT 0,
        \`currency\` VARCHAR(10) NOT NULL DEFAULT 'CDF',
        \`code_remise\` VARCHAR(255) NOT NULL,
        \`statut\` ENUM('en_attente','remise','ouverture_confirmee') NOT NULL DEFAULT 'en_attente',
        \`date_remise\` DATETIME NULL,
        \`date_ouverture\` DATETIME NULL,
        \`anomalie_ouverture\` VARCHAR(255) NULL,
        \`adresse_livraison\` VARCHAR(255) NULL,
        \`id_transporteur\` INT NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_livraison_transaction\` (\`transaction\`),
        UNIQUE KEY \`idx_livraison_code_remise\` (\`code_remise\`)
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
