/**
 * Caisse de rétribution membre (Coopérative -> Producteur/Agriculteur) -
 * voir model.retributions.ts, helper.retributionmembre.ts et
 * controller.retributions.ts. Même convention que les migrations
 * précédentes (migrate-reversements-cooperatives.js) : pas d'outil de
 * migration formel (SYNC_MODELS=false en prod).
 *
 * Usage (développement) :
 *   node migrate-retributions-membres.js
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
    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_retributions\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`id_membre\` INT NOT NULL,
        \`id_cooperative\` INT NOT NULL,
        \`reference\` VARCHAR(255) NOT NULL,
        \`montant\` FLOAT NOT NULL,
        \`currency\` VARCHAR(10) NOT NULL DEFAULT 'CDF',
        \`mode\` ENUM('cash','mobile_money') NOT NULL,
        \`statut\` ENUM('en_attente','reussi','echoue') NOT NULL DEFAULT 'en_attente',
        \`telephone_destinataire\` VARCHAR(255) NULL,
        \`numero_transaction\` VARCHAR(255) NULL,
        \`capture_ecran_url\` VARCHAR(255) NULL,
        \`piece_jointe_recu_url\` VARCHAR(255) NULL,
        \`est_retrait_tiers\` TINYINT(1) NULL DEFAULT 0,
        \`nom_mandataire\` VARCHAR(255) NULL,
        \`photo_mandataire_url\` VARCHAR(255) NULL,
        \`image_procuration_url\` VARCHAR(255) NULL,
        \`motif_echec\` VARCHAR(255) NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_retribution_reference\` (\`reference\`),
        UNIQUE KEY \`idx_retribution_numero_transaction\` (\`numero_transaction\`),
        KEY \`idx_retribution_membre\` (\`id_membre\`),
        KEY \`idx_retribution_cooperative\` (\`id_cooperative\`)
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
