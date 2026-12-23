/**
 * Migration manuelle : contour GPS des parcelles (model.parcelles.ts,
 * helper.parcellesgeo.ts). Même convention que les autres migrate-*.js.
 *
 * - superficie_ha passe à 4 décimales (0,0001 ha = 1 m²) : c'est la surface
 *   MESURÉE quand un contour existe, calculée par le serveur ;
 * - superficie_declaree_ha : ce que l'agriculteur annonce (facultatif) ;
 * - mode_mesure : 'polygone' (contour relevé en marchant) ou 'declaratif' ;
 * - gps_polygone : sommets [lat, lng] en JSON ; perimetre_m, gps_nb_points,
 *   gps_precision_moy : qualité du relevé.
 *
 * Usage (développement) :  node migrate-parcelles-polygone.js
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-parcelles-polygone.js
 *
 * Sûr à relancer : chaque colonne n'est ajoutée que si elle manque.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const TABLE = '__tbl_ecom_parcelles';

const COLONNES = [
    ['superficie_declaree_ha', 'DECIMAL(12,4) NULL AFTER `superficie_ha`'],
    ['mode_mesure', "VARCHAR(15) NOT NULL DEFAULT 'declaratif' AFTER `superficie_declaree_ha`"],
    ['gps_polygone', 'MEDIUMTEXT NULL AFTER `gps_captured_at`'],
    ['perimetre_m', 'DECIMAL(12,2) NULL AFTER `gps_polygone`'],
    ['gps_nb_points', 'INT NULL AFTER `perimetre_m`'],
    ['gps_precision_moy', 'DECIMAL(8,2) NULL AFTER `gps_nb_points`'],
];

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    const [cols] = await c.execute(
        'SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, TABLE]);
    const existantes = new Map(cols.map((r) => [r.COLUMN_NAME, r.COLUMN_TYPE]));
    if (!existantes.size) throw new Error(`table ${TABLE} introuvable`);

    if (existantes.get('superficie_ha') !== 'decimal(12,4)') {
        await c.execute(`ALTER TABLE \`${TABLE}\` MODIFY \`superficie_ha\` DECIMAL(12,4) NOT NULL`);
        console.log('OK  : superficie_ha -> DECIMAL(12,4)');
    } else console.log('déjà: superficie_ha DECIMAL(12,4)');

    for (const [nom, def] of COLONNES) {
        if (existantes.has(nom)) { console.log(`déjà: ${nom}`); continue; }
        await c.execute(`ALTER TABLE \`${TABLE}\` ADD COLUMN \`${nom}\` ${def}`);
        console.log(`OK  : ${nom}`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
