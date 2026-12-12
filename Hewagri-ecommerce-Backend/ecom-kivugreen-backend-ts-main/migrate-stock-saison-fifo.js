/**
 * Migration manuelle pour la saison agricole sur l'approvisionnement
 * (model.stocks.ts : campagne/annee) et le suivi par lot pour FIFO/FEFO
 * (model.histories.ts : qte_restante) - même convention que
 * migrate-produits-stock.js : ce projet n'a pas d'outil de migration
 * (SYNC_MODELS=false en prod, voir .env.production.example).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-stock-saison-fifo.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-stock-saison-fifo.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER ignore juste l'erreur
 * "colonne déjà existante" ; le backfill de qte_restante ne touche que les
 * lignes où il est encore NULL (0 ligne affectée au second passage).
 *
 * IMPORTANT (backfill qte_restante) : les lignes __tbl_ecom_historiquesstocks
 * déjà en base avant cette migration n'ont jamais pu être consommées (aucun
 * mécanisme de sortie de stock n'existait avant Services.consommerStockLots) -
 * leur quantité restante réelle est donc connue avec certitude et vaut `qte`.
 * Ce n'est pas une donnée reconstituée/approximée.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_stocks` ADD COLUMN `campagne` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_stocks` ADD COLUMN `annee` INT NULL",
    "ALTER TABLE `__tbl_ecom_historiquesstocks` ADD COLUMN `qte_restante` INT NULL",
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
            "UPDATE `__tbl_ecom_historiquesstocks` SET `qte_restante` = `qte` WHERE `qte_restante` IS NULL"
        );
        console.log('OK  ', 'backfill qte_restante ->', result.affectedRows, 'lignes');
    } catch (e) {
        console.log('SKIP', 'backfill qte_restante ->', e.message);
    }

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
