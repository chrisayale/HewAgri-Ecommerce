/**
 * Migration manuelle pour le ciblage marketplace/production et la méthode
 * de gestion de stock des produits (voir model.produits.ts) - même
 * convention que migrate-cooperative-cycle.js : ce projet n'a pas d'outil
 * de migration (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-produits-stock.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-produits-stock.js
 *
 * Sûr à relancer plusieurs fois : chaque instruction est indépendante et
 * ignore juste l'erreur "colonne déjà existante".
 *
 * IMPORTANT : les produits déjà en base avant cette migration restent
 * actif_marketplace=true / actif_production=true / methode_gestion_stock='FIFO'
 * (valeurs par défaut) - aucun produit existant n'est retiré du marketplace
 * ou de la production par cette migration.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `actif_marketplace` TINYINT(1) NOT NULL DEFAULT 1",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `actif_production` TINYINT(1) NOT NULL DEFAULT 1",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `methode_gestion_stock` ENUM('FIFO','FEFO') NOT NULL DEFAULT 'FIFO'",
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
