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
 * IMPORTANT (backfill qte_restante) : les ventes passées ont déjà décrémenté
 * le stock agrégé (__tbl_ecom_hasproducts.qte) sans toucher aux lignes
 * d'entrée. Recopier `qte` gonflerait donc le stock (ex. 620 entrés pour 50
 * réellement en stock). Le stock réel agrégé est réparti sur les lignes
 * selon la règle FIFO - les plus anciennes ont été vendues en premier, le
 * restant se trouve dans les plus récentes - comme reconstituerQteRestante()
 * (src/__helpers/helper.stockparproduit.ts), utilisé à la volée par
 * GET /stocks/stock/parproduit tant que cette migration n'est pas passée.
 * Sans stock agrégé connu pour un produit, la ligne garde `qte`.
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
        const [lignes] = await connection.execute(
            "SELECT id, qte, date_production, createdAt, TblEcomProduitId AS p, TblEcomCooperativeId AS c FROM `__tbl_ecom_historiquesstocks` WHERE `qte_restante` IS NULL"
        );
        const [agreges] = await connection.execute("SELECT TblEcomProduitId AS p, TblEcomCooperativeId AS c, qte FROM `__tbl_ecom_hasproducts`");
        const [suivis] = await connection.execute(
            "SELECT TblEcomProduitId AS p, TblEcomCooperativeId AS c, SUM(qte_restante) AS r FROM `__tbl_ecom_historiquesstocks` WHERE `qte_restante` IS NOT NULL GROUP BY p, c"
        );
        const cle = (x) => `${x.c}:${x.p}`;
        const stock = new Map(agreges.map((x) => [cle(x), Number(x.qte) || 0]));
        const dejaSuivi = new Map(suivis.map((x) => [cle(x), Number(x.r) || 0]));
        const dateFr = (d) => { const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(d || '')); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : new Date(d).getTime() || 0; };
        const groupes = new Map();
        for (const l of lignes) { if (!groupes.has(cle(l))) groupes.set(cle(l), []); groupes.get(cle(l)).push(l); }
        let maj = 0;
        for (const [k, ls] of groupes) {
            let reste = stock.has(k) ? Math.max(0, stock.get(k) - (dejaSuivi.get(k) || 0)) : Infinity;
            ls.sort((a, b) => (dateFr(b.date_production || b.createdAt) - dateFr(a.date_production || a.createdAt)) || b.id - a.id);
            for (const l of ls) {
                const q = Math.min(Math.max(0, Number(l.qte) || 0), reste);
                reste -= q;
                await connection.execute("UPDATE `__tbl_ecom_historiquesstocks` SET `qte_restante` = ? WHERE id = ? AND `qte_restante` IS NULL", [q, l.id]);
                maj += 1;
            }
        }
        console.log('OK  ', 'backfill qte_restante (FIFO sur le stock agrégé) ->', maj, 'lignes');
    } catch (e) {
        console.log('SKIP', 'backfill qte_restante ->', e.message);
    }

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
