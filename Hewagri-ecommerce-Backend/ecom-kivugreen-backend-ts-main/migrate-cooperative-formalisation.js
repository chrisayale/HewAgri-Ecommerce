/**
 * Migration manuelle pour le statut formel/informel détaillé (forme
 * juridique, documents, compte Mobile Money business - voir
 * model.cooperatives.ts et helper.formalisation.ts) - même convention que
 * migrate-cooperative-finance.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-cooperative-formalisation.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-cooperative-formalisation.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER ignore juste l'erreur
 * "colonne déjà existante".
 *
 * IMPORTANT : les coopératives déjà en base restent avec forme_juridique=
 * NULL, documents=[] et compte_mobile_money_business=false (aucune pièce
 * ni statut rétrofabriqué - leur indice de formalisation en tiendra compte
 * tel quel, à compléter progressivement via POST /cooperative/:id/documents).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `forme_juridique` ENUM('societe','gie','asbl_ong') NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `documents` JSON NULL",
    "ALTER TABLE `__tbl_ecom_cooperatives` ADD COLUMN `compte_mobile_money_business` TINYINT(1) NOT NULL DEFAULT 0",
    // Formes coopératives OHADA/SNCOOP (SCOOPS, SCOOP-CA, faîtière) - les
    // anciennes valeurs sont conservées pour les coopératives existantes.
    // MODIFY est idempotent : relançable sans risque.
    "ALTER TABLE `__tbl_ecom_cooperatives` MODIFY COLUMN `forme_juridique` ENUM('scoops','scoop_ca','faitiere','societe','gie','asbl_ong') NULL",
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

    try {
        const [result] = await connection.execute(
            "UPDATE `__tbl_ecom_cooperatives` SET `documents` = JSON_ARRAY() WHERE `documents` IS NULL"
        );
        console.log('OK  ', 'backfill documents=[] ->', result.affectedRows, 'lignes');
    } catch (e) {
        console.log('SKIP', 'backfill documents ->', e.message);
    }

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
