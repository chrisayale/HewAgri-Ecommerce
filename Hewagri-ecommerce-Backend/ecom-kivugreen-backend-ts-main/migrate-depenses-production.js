/**
 * Migration manuelle : dépenses de production saisonnières (voir
 * model.depensesproduction.ts, helper.cashflowsaison.ts) - E-commerce
 * (espace agriculteur) + POS. Ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod).
 *
 * Usage : node migrate-depenses-production.js
 * Sûr à relancer plusieurs fois (ignore "table/colonne déjà existante").
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const REQUETES = [
    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_depensesproduction\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`poste\` VARCHAR(50) NOT NULL,
        \`montant\` FLOAT NOT NULL,
        \`currency\` VARCHAR(5) NOT NULL DEFAULT 'CDF',
        \`campagne\` VARCHAR(5) NULL,
        \`annee\` INT NOT NULL,
        \`description\` VARCHAR(255) NULL,
        \`TblEcomUserId\` INT NULL,
        \`TblEcomCooperativeId\` INT NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_depenses_membre_coop_saison\` (\`TblEcomUserId\`, \`TblEcomCooperativeId\`, \`annee\`, \`campagne\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });

    for (const sql of REQUETES) {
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
