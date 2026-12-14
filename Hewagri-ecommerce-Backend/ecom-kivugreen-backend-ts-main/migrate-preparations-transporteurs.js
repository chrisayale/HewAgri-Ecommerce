/**
 * Migration manuelle pour le workflow de préparation/transfert des
 * commandes marketplace et les transporteurs partenaires - voir
 * model.preparationscommande.ts, model.transporteurs.ts et
 * model.configs.ts (penalite_refus_commande). Même convention que
 * migrate-cooperative-finance.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-preparations-transporteurs.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-preparations-transporteurs.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER/CREATE/INSERT ignore juste
 * l'erreur "colonne/table/ligne déjà existante".
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const STATEMENTS = [
    "ALTER TABLE `__tbl_ecom_configs` ADD COLUMN `penalite_refus_commande` FLOAT NULL DEFAULT 10000",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_transporteurs\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`nom\` VARCHAR(255) NOT NULL,
        \`email\` VARCHAR(255) NULL,
        \`phone\` VARCHAR(255) NULL,
        \`description\` VARCHAR(255) NULL,
        \`createdby\` INT NULL,
        \`id_responsable\` INT NULL,
        \`statut\` ENUM('en_attente','active','rejetee','inactive') NOT NULL DEFAULT 'en_attente',
        \`motif_rejet\` VARCHAR(255) NULL,
        \`demande_par\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_preparationscommande\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`transaction\` VARCHAR(255) NOT NULL,
        \`id_cooperative\` INT NOT NULL,
        \`etape\` ENUM('nouvelle','acceptee','refusee','prete_transfert','transfert_prepare','en_route') NOT NULL DEFAULT 'nouvelle',
        \`motif_refus\` VARCHAR(255) NULL,
        \`penalite_appliquee\` FLOAT NULL,
        \`date_fin_preparation_proposee\` DATETIME NULL,
        \`statut_validation_preparation\` ENUM('en_attente','validee','refusee') NULL,
        \`motif_refus_preparation\` VARCHAR(255) NULL,
        \`dernier_rappel_le\` DATETIME NULL,
        \`chauffeur_nom\` VARCHAR(255) NULL,
        \`vehicule_plaque\` VARCHAR(255) NULL,
        \`id_transporteur\` INT NULL,
        \`date_depart\` DATETIME NULL,
        \`createdby\` INT NULL,
        \`createdAt\` DATETIME NULL,
        \`updatedAt\` DATETIME NULL,
        \`deletedAt\` DATETIME NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_preparation_transaction_coop\` (\`transaction\`, \`id_cooperative\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    "INSERT INTO `__tbl_ecom_roles` (`id`, `role`, `description`) VALUES (8, 'transporteur_partenaire', 'Responsable transporteur partenaire')",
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
