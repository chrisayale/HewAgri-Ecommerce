/**
 * Contrôle qualité/quantité à l'arrivée à l'entrepôt KivuGreen - voir
 * model.controlequalite.ts, helper.controlequalite.ts et
 * controller.controlequalite.ts. Même convention que les migrations
 * précédentes (pas d'outil de migration formel, SYNC_MODELS=false en prod).
 *
 * Usage (développement) :
 *   node migrate-controle-qualite.js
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
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `whatsapp_contact` VARCHAR(255) NULL",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_controlequalites\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`id_preparation\` INT NOT NULL,
        \`transaction\` VARCHAR(255) NOT NULL,
        \`id_cooperative\` INT NOT NULL,
        \`quantite_attendue\` FLOAT NOT NULL,
        \`quantite_recue\` FLOAT NULL,
        \`statut_conformite\` ENUM('en_attente','conforme','non_conforme') NOT NULL DEFAULT 'en_attente',
        \`anomalies\` TEXT NULL,
        \`penalite_montant\` FLOAT NULL,
        \`statut_paiement\` ENUM('bloque','autorise','programme') NOT NULL DEFAULT 'bloque',
        \`date_paiement_prevue\` DATETIME NULL,
        \`id_validateur\` INT NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_controlequalite_preparation\` (\`id_preparation\`),
        KEY \`idx_controlequalite_cooperative\` (\`id_cooperative\`)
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
