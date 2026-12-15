/**
 * Traçabilité vente -> producteur (voir model.commandeslots.ts,
 * helper.stockexit.ts consommerStockLots et helper.ventesmembre.ts) : une
 * ligne par lot de livraison consommé par une ligne de commande. Même
 * convention que les migrations précédentes (pas d'outil de migration
 * formel, SYNC_MODELS=false en prod).
 *
 * À EXÉCUTER AVANT de déployer le backend qui écrit dans cette table
 * (sans elle, la sortie de stock reste correcte : l'écriture de traçabilité
 * est ignorée et journalisée, voir helper.stockexit.ts).
 *
 * Usage (développement) :
 *   node migrate-commandes-lots.js
 *
 * Les commandes passées AVANT cette migration ne sont pas attribuables à un
 * producteur (la répartition par lot n'était pas conservée) : aucun backfill
 * n'est tenté, pour ne jamais inventer une attribution.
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
    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_commandeslots\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`id_commande\` INT NOT NULL,
        \`transaction\` VARCHAR(255) NULL,
        \`id_historique\` INT NOT NULL,
        \`id_membre\` INT NOT NULL,
        \`id_cooperative\` INT NOT NULL,
        \`id_produit\` INT NOT NULL,
        \`qte\` FLOAT NOT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_commandelot_membre\` (\`id_membre\`, \`id_cooperative\`),
        KEY \`idx_commandelot_commande\` (\`id_commande\`),
        KEY \`idx_commandelot_historique\` (\`id_historique\`)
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
