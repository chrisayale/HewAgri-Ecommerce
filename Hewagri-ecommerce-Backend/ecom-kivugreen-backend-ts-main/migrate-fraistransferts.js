/**
 * Frais de transfert coopérative -> entrepôt KivuGreen, PAR coopérative et
 * PAR produit (selon son unité de mesure principale) - voir
 * model.fraistransferts.ts, helper.fraistransfert.ts,
 * controller.fraistransfert.ts. Intégré au prix e-commerce (prix_total =
 * prix coopérative + frais de transfert) dans Services.placecommande.
 * Même convention que les migrations précédentes (pas d'outil de migration
 * formel, SYNC_MODELS=false en prod).
 *
 * Usage (développement) :
 *   node migrate-fraistransferts.js
 *
 * Sûr à relancer plusieurs fois. Les commandes déjà en base restent avec
 * frais_transfert_unitaire/frais_transfert_total=NULL (jamais de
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
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `frais_transfert_unitaire` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `frais_transfert_total` FLOAT NULL",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_fraistransferts\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`id_cooperative\` INT NOT NULL,
        \`id_produit\` INT NOT NULL,
        \`montant_cdf\` FLOAT NOT NULL DEFAULT 0,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_fraistransfert_coop_produit\` (\`id_cooperative\`, \`id_produit\`)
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
