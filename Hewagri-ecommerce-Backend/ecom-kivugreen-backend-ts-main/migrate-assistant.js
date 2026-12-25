/**
 * Migration manuelle : assistant WhatsApp.
 *   - __tbl_ecom_assistant_conversations : une ligne par numéro (étape, silence, plafonds du jour) ; pas les échanges.
 *   - __tbl_ecom_assistant_reglages      : allumé ou éteint. Table vide = éteint.
 * Crée seulement des tables neuves. À passer AVANT de déployer. Sûr à relancer.
 * Usage : node migrate-assistant.js   (lit .env, comme migrate-intrants.js)
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const TABLES = {
    __tbl_ecom_assistant_conversations: `
        id INT NOT NULL AUTO_INCREMENT, telephone VARCHAR(20) NOT NULL, nom VARCHAR(80) NULL, contexte JSON NULL, muet TINYINT(1) NOT NULL DEFAULT 0,
        pause_jusqua DATETIME NULL, attend_humain_depuis DATETIME NULL, demande VARCHAR(500) NULL, jour DATE NULL,
        messages_jour INT NOT NULL DEFAULT 0, photos_jour INT NOT NULL DEFAULT 0, questions_jour INT NOT NULL DEFAULT 0,
        createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL,
        PRIMARY KEY (id), UNIQUE KEY uniq_assistant_telephone (telephone), KEY idx_assistant_attente (attend_humain_depuis), KEY idx_assistant_jour (jour)`,
    __tbl_ecom_assistant_reglages: `
        id INT NOT NULL, actif TINYINT(1) NOT NULL DEFAULT 0, modifie_par INT NULL, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL, PRIMARY KEY (id)`,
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
