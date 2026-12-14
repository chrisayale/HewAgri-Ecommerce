/**
 * Migration manuelle pour les frais d'adhésion configurables et le taux de
 * commission coopérative sur chaque vente (voir model.cooperatives.ts,
 * model.commandes.ts et model.paiementsadhesion.ts - nouvelle table) - même
 * convention que migrate-cooperative-cycle.js : ce projet n'a pas d'outil de
 * migration (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-cooperative-finance.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-cooperative-finance.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER/CREATE ignore juste l'erreur
 * "colonne/table déjà existante".
 *
 * IMPORTANT : les coopératives et commandes déjà en base restent avec
 * frais_adhesion_montant=0 / taux_commission_vente=0 (valeurs par défaut,
 * neutres) et taux_commission_applique/montant_commission_cooperative/
 * montant_net_producteur=NULL sur les commandes existantes (aucun taux
 * rétrofabriqué pour l'historique).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `frais_adhesion_montant` FLOAT NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `frais_adhesion_periodicite` ENUM('unique','mensuelle','saisonniere','annuelle','datee') NOT NULL DEFAULT 'annuelle'",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `frais_adhesion_periode_actuelle` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `frais_adhesion_periode_debut` DATE NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `frais_adhesion_periode_fin` DATE NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `taux_commission_vente` FLOAT NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `taux_commission_applique` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `montant_commission_cooperative` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_commandes` ADD COLUMN `montant_net_producteur` FLOAT NULL",
    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_paiementsadhesion\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`montant\` FLOAT NOT NULL,
        \`periode\` VARCHAR(255) NOT NULL,
        \`date_paiement\` DATE NULL,
        \`TblEcomUserId\` INT NULL,
        \`TblEcomCooperativeId\` INT NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_paiementsadhesion_coop_periode\` (\`TblEcomCooperativeId\`, \`periode\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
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
