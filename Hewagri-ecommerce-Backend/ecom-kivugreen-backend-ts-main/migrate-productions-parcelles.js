/**
 * Migration manuelle : origine des productions livrées
 * (model.productionsparcelles.ts, helper.productionparcelles.ts).
 *   - table __tbl_ecom_productions_parcelles : pour chaque produit livré
 *     (__tbl_ecom_historiquesstocks), les parcelles du membre et la quantité
 *     venant de chacune.
 * Les livraisons déjà enregistrées restent sans parcelle : leur origine n'est
 * pas connue et n'est jamais devinée.
 *
 * À passer AVANT de déployer le code. Sûr à relancer (CREATE TABLE IF NOT EXISTS).
 *
 * Usage : node migrate-productions-parcelles.js   (lit .env : DB_HOST,
 * DB_NAME, DB_USER, DB_PASSWORD - ne jamais mettre le mot de passe en dur).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const TABLE = '__tbl_ecom_productions_parcelles';

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    const [existe] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, TABLE]);
    if (existe.length) console.log(`déjà: table ${TABLE}`);
    else {
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
            id INT NOT NULL AUTO_INCREMENT,
            id_historique INT NOT NULL,
            id_parcelle INT NOT NULL,
            id_produit INT NOT NULL,
            id_unite INT NULL,
            id_user INT NOT NULL,
            id_cooperative INT NOT NULL,
            qte DECIMAL(12,2) NOT NULL,
            repartition VARCHAR(10) NOT NULL DEFAULT 'saisie',
            campagne VARCHAR(255) NULL,
            annee INT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_historique_parcelle (id_historique, id_parcelle),
            KEY idx_parcelle (id_parcelle),
            KEY idx_user (id_user),
            KEY idx_cooperative (id_cooperative)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${TABLE} créée`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
