/**
 * Migration manuelle : gestion de la météo dans l'administration.
 *   - __tbl_ecom_meteo_reglages : météo ouverte ou fermée, seuils d'alerte. Table vide = ouverte, seuils d'origine.
 *   - __tbl_ecom_meteo_messages : messages officiels montrés avec la météo (site et WhatsApp).
 * Crée seulement des tables neuves. À passer AVANT de déployer. Sûr à relancer.
 * Usage : node migrate-meteo-reglages.js   (lit .env, comme migrate-assistant.js)
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const TABLES = {
    __tbl_ecom_meteo_reglages: `
        id INT NOT NULL, actif TINYINT(1) NOT NULL DEFAULT 1, seuils JSON NULL, modifie_par INT NULL,
        createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL, PRIMARY KEY (id)`,
    __tbl_ecom_meteo_messages: `
        id INT NOT NULL AUTO_INCREMENT, titre VARCHAR(120) NOT NULL, message VARCHAR(600) NOT NULL, niveau VARCHAR(12) NOT NULL, provinces JSON NULL,
        debut DATETIME NOT NULL, fin DATETIME NOT NULL, arrete TINYINT(1) NOT NULL DEFAULT 0, modifie_par INT NULL,
        createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL, PRIMARY KEY (id), KEY idx_meteo_messages_fin (fin)`,
};

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: parseInt(DB_PORT, 10), user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    for (const [table, colonnes] of Object.entries(TABLES)) {
        const [deja] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]);
        if (deja.length) { console.log(`--  : table ${table} existe déjà`); continue; }
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colonnes}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${table} créée`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
