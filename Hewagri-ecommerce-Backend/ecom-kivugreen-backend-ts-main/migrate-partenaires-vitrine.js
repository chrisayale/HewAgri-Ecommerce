/**
 * Migration manuelle : partenaires visibles sur l'e-commerce (controller.vitrine.ts).
 *   - __tbl_ecom_partenaires_vitrine : logo, texte et contacts publics de chaque
 *     banque ou partenaire choisi. Personne n'est mis en ligne par la migration.
 * Crée seulement une table neuve. À passer AVANT de déployer. Sûr à relancer.
 * Usage : node migrate-partenaires-vitrine.js   (lit .env, comme migrate-hewagri-ai.js)
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const TABLE = '__tbl_ecom_partenaires_vitrine';

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: parseInt(DB_PORT, 10), user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    const [deja] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, TABLE]);
    if (deja.length) console.log(`--  : table ${TABLE} existe déjà`);
    else {
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
            id INT NOT NULL AUTO_INCREMENT,
            genre VARCHAR(12) NOT NULL,
            id_source INT NOT NULL,
            en_ligne TINYINT(1) NOT NULL DEFAULT 0,
            logo VARCHAR(160) NULL,
            nom_affiche VARCHAR(120) NULL,
            presentation VARCHAR(600) NULL,
            site_web VARCHAR(300) NULL,
            phone_public VARCHAR(20) NULL,
            email_public VARCHAR(160) NULL,
            adresse VARCHAR(200) NULL,
            position INT NULL,
            modifie_par INT NULL,
            createdAt DATETIME NOT NULL,
            updatedAt DATETIME NOT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_source (genre, id_source)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${TABLE} créée`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
