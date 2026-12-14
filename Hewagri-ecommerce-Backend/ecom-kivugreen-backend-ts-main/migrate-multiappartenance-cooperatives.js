/**
 * Migration manuelle pour la multi-appartenance des agriculteurs à plusieurs
 * coopératives (voir model.users.ts, model.hasmembers.ts) - même convention
 * que migrate-cooperative-finance.js : ce projet n'a pas d'outil de
 * migration (SYNC_MODELS=false en prod).
 *
 * Usage (développement, utilise les valeurs par défaut de config/local.ts) :
 *   node migrate-multiappartenance-cooperatives.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-multiappartenance-cooperatives.js
 *
 * Sûr à relancer plusieurs fois : chaque ALTER ignore juste l'erreur
 * "colonne déjà existante", et le backfill ne touche que les lignes qui en
 * ont besoin (idempotent).
 *
 * Rétrocompatibilité : chaque membre déjà rattaché aujourd'hui à UNE SEULE
 * coopérative (cas de loin le plus fréquent avant cette migration) est
 * attaché comme PRINCIPAL de cette même coopérative - aucune donnée
 * existante n'est perdue ou déplacée, `Hasmembers.TblEcomCooperativeId`
 * reste inchangé.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_users` ADD COLUMN `cooperative_principale_id` INT NULL",
    "ALTER TABLE `__tbl_ecom_hasmembers` ADD COLUMN `est_principale` TINYINT(1) NOT NULL DEFAULT 0",
    "ALTER TABLE `__tbl_ecom_hasmembers` ADD COLUMN `date_adhesion` DATETIME NULL",
    "ALTER TABLE `__tbl_ecom_hasmembers` ADD COLUMN `statut` VARCHAR(20) NOT NULL DEFAULT 'actif'",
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

    // Backfill : pour chaque membre n'ayant encore AUCUNE adhésion marquée
    // principale, désigner comme principale sa plus ancienne adhésion
    // (celle avec le plus petit id) et reporter l'id de cette coopérative
    // sur Users.cooperative_principale_id.
    const [utilisateursSansPrincipale] = await connection.execute(`
        SELECT DISTINCT h.TblEcomUserId AS id_user
        FROM __tbl_ecom_hasmembers h
        WHERE h.TblEcomUserId NOT IN (
            SELECT TblEcomUserId FROM __tbl_ecom_hasmembers WHERE est_principale = 1
        )
    `);

    let traites = 0;
    for (const { id_user } of utilisateursSansPrincipale) {
        const [adhesions] = await connection.execute(
            'SELECT id, TblEcomCooperativeId, createdAt FROM __tbl_ecom_hasmembers WHERE TblEcomUserId = ? ORDER BY id ASC LIMIT 1',
            [id_user]
        );
        if (adhesions.length === 0) continue;
        const premiere = adhesions[0];

        await connection.execute(
            'UPDATE __tbl_ecom_hasmembers SET est_principale = 1, date_adhesion = COALESCE(date_adhesion, createdAt) WHERE id = ?',
            [premiere.id]
        );
        await connection.execute(
            'UPDATE __tbl_ecom_users SET cooperative_principale_id = ? WHERE id = ? AND cooperative_principale_id IS NULL',
            [premiere.TblEcomCooperativeId, id_user]
        );
        traites++;
    }
    console.log(`Backfill cooperative_principale_id/est_principale : ${traites} membre(s) traité(s).`);

    await connection.end();
}

migrer().catch((e) => { console.error(e); process.exit(1); });
