/**
 * Migration manuelle : mise en ligne marketplace explicite (voir
 * model.hasproducts.ts, helper.marketplacepricing.ts) - une livraison de
 * stock n'est plus automatiquement visible sur l'e-commerce ; seule une
 * action "Mettre en ligne" (POS) le rend visible. Ce projet n'a pas d'outil
 * de migration (SYNC_MODELS=false en prod).
 *
 * Usage : node migrate-marketplace-enligne.js
 * Sûr à relancer plusieurs fois (ignore "colonne déjà existante").
 *
 * Rétrocompatibilité : les lignes Hasproducts déjà existantes restent avec
 * est_en_ligne=0 (NON publiées) - elles devront être explicitement "mises
 * en ligne" via le nouveau flux POS, ce qui est le comportement attendu
 * (avant cette migration, elles étaient visibles sans contrôle explicite).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_hasproducts` ADD COLUMN `est_en_ligne` TINYINT(1) NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_hasproducts` ADD COLUMN `qte_en_ligne` INT NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_hasproducts` ADD COLUMN `cout_approvisionnement` FLOAT NULL",
    // Rétrocompatibilité : initialise cout_approvisionnement depuis le
    // prix_unitaire déjà en place (sinon NULL -> aucune alerte prix<coût
    // possible pour les lignes jamais republiées).
    "UPDATE `__tbl_ecom_hasproducts` SET `cout_approvisionnement` = `prix_unitaire` WHERE `cout_approvisionnement` IS NULL",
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
