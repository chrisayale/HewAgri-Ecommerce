/**
 * Migration manuelle pour la galerie (3 images), l'unité de mesure +
 * équivalence en kg et la quantité minimum à commander des produits (voir
 * model.produits.ts) - même convention que migrate-produits-stock.js : ce
 * projet n'a pas d'outil de migration (SYNC_MODELS=false en prod, voir
 * .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-produits-ecommerce.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-produits-ecommerce.js
 *
 * Sûr à relancer plusieurs fois : chaque instruction est indépendante et
 * ignore juste l'erreur "colonne déjà existante".
 *
 * IMPORTANT : les produits déjà en base avant cette migration restent
 * unite_mesure='kg' / equivalence_kg=1 / qte_min_commande=1 (valeurs par
 * défaut, cohérentes - une équivalence de 1 pour l'unité 'kg' ne fausse
 * aucun calcul de poids existant) et image2/image3 restent NULL (pas de
 * galerie reconstituée).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `image2` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `image3` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `unite_mesure` VARCHAR(255) NOT NULL DEFAULT 'kg'",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `equivalence_kg` FLOAT NOT NULL DEFAULT 1",
    "ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `qte_min_commande` INT NOT NULL DEFAULT 1",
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
