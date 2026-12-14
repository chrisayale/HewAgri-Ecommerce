/**
 * Migration manuelle pour l'espace banque partenaire complet et la gestion
 * des partenaires (voir model.banks.ts, model.users.ts, model.partenaires.ts
 * - nouvelle table) - même convention que migrate-cooperative-finance.js :
 * ce projet n'a pas d'outil de migration (SYNC_MODELS=false en prod, voir
 * .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-partenaires-banques.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-partenaires-banques.js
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
    "ALTER TABLE `__tbl_ecom_banks` ADD COLUMN `statut` ENUM('en_attente','active','rejetee','inactive') NOT NULL DEFAULT 'en_attente'",
    "ALTER TABLE `__tbl_ecom_banks` ADD COLUMN `motif_rejet` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_banks` ADD COLUMN `demande_par` INT NULL",
    // Les banques déjà en base ont forcément déjà un compte (id_responsable)
    // avant cette migration - les considérer actives, pas en_attente.
    "UPDATE `__tbl_ecom_banks` SET `statut` = 'active' WHERE `id_responsable` IS NOT NULL AND `id_responsable` != 0",

    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `pin_hash` VARCHAR(255) NULL",

    `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_partenaires\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`nom\` VARCHAR(255) NOT NULL,
        \`type\` VARCHAR(255) NULL,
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

    "INSERT INTO `__tbl_ecom_roles` (`id`, `role`, `description`) VALUES (6, 'banque_partenaire', 'Responsable banque partenaire')",
    "INSERT INTO `__tbl_ecom_roles` (`id`, `role`, `description`) VALUES (7, 'partenaire', 'Responsable autre partenaire (ONG, fournisseur, etc.)')",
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
