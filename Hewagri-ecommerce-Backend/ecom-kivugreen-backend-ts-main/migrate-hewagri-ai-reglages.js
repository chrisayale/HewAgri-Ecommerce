/**
 * Migration manuelle : clé Gemini de HewAgri AI saisie dans l'administration.
 *   - __tbl_ecom_ia_reglages : une seule ligne ; la clé y est chiffrée
 *     (helper.chiffrement.ts), jamais en clair.
 * Crée seulement une table neuve. À passer AVANT de déployer. Sûr à relancer.
 * Usage : node migrate-hewagri-ai-reglages.js   (lit .env, comme migrate-hewagri-ai.js)
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const TABLE = '__tbl_ecom_ia_reglages';

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: parseInt(DB_PORT, 10), user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    const [deja] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, TABLE]);
    if (deja.length) console.log(`--  : table ${TABLE} existe déjà`);
    else {
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
            id INT NOT NULL,
            cle_chiffree VARCHAR(800) NULL,
            cle_fin VARCHAR(4) NULL,
            modifie_par INT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            PRIMARY KEY (id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${TABLE} créée`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
