/**
 * Migration manuelle pour le cycle "demande -> validation" de coopérative
 * (voir model.cooperatives.ts) - même convention que migrate-credit-scoring.js
 * et add_columns.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-cooperative-cycle.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-cooperative-cycle.js
 *
 * Sûr à relancer plusieurs fois : chaque instruction est indépendante et
 * ignore juste l'erreur "colonne déjà existante".
 *
 * IMPORTANT : les coopératives déjà en base avant cette migration restent
 * à `statut = 'active'` (defaultValue du modèle) - seules les nouvelles
 * demandes (ecommerce/mobile POS) démarrent 'en_attente'.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `statut` ENUM('en_attente','active','rejetee','inactive') NOT NULL DEFAULT 'active'",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `demande_par` INT NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `motif_rejet` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `date_creation` DATE NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `nombre_membres_declares` INT NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `pin_hash` VARCHAR(255) NULL",
    // Moyens de paiement (voir controller.cooperatives.ts validerMoyensPaiement) :
    // mobile_money (1 à 4 entrées obligatoires), comptes_bancaires (0 à 4, facultatif).
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `mobile_money` JSON NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `comptes_bancaires` JSON NULL",
    // Comité de gestion, cultures cultivées, parcelles communautaires (voir
    // controller.cooperatives.ts validerComiteGestion/validerCulturesCultivees/
    // validerParcellesCommunautaires).
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `comite_gestion` JSON NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `cultures_cultivees` JSON NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `a_parcelles_communautaires` TINYINT(1) NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `parcelles_communautaires` JSON NULL",
    // Idempotent même si `statut` existe déjà avec l'ENUM à 3 valeurs
    // (ajout de desactiver() après coup) - MODIFY COLUMN n'échoue pas si
    // la définition est déjà identique.
    "ALTER TABLE `__tbl_ecom_cooperatives` MODIFY COLUMN `statut` ENUM('en_attente','active','rejetee','inactive') NOT NULL DEFAULT 'active'",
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

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
