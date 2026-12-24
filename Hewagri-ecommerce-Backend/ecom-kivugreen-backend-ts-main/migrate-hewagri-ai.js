/**
 * Migration manuelle : HewAgri AI (controller.hewagriai.ts, model.hewagriai.ts).
 *   - __tbl_ecom_ia_diagnostics : analyses de photos et de vidéos ;
 *   - __tbl_ecom_ia_questions   : questions posées sur une analyse ;
 *   - __tbl_ecom_ia_experts     : agronomes, vétérinaires et pharmacies ;
 *   - __tbl_ecom_ia_traitements : catalogue local des traitements.
 * Crée seulement des tables neuves : aucune donnée existante n'est touchée.
 *
 * À passer AVANT de déployer le code. Sûr à relancer.
 * Usage : node migrate-hewagri-ai.js   (lit .env : DB_HOST, DB_PORT, DB_NAME,
 * DB_USER, DB_PASSWORD - ne jamais mettre le mot de passe en dur).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const DATES = 'createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL';
const VALIDATION = `
        statut VARCHAR(20) NOT NULL DEFAULT 'en_attente',
        motif_rejet VARCHAR(500) NULL,
        propose_par INT NULL,
        traite_par INT NULL`;
const TABLES = {
    __tbl_ecom_ia_diagnostics: `
        id INT NOT NULL AUTO_INCREMENT,
        id_user INT NOT NULL,
        media VARCHAR(10) NOT NULL,
        image VARCHAR(160) NULL,
        domaine VARCHAR(10) NOT NULL DEFAULT 'auto',
        espece_indiquee VARCHAR(120) NULL,
        notes VARCHAR(600) NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'en_cours',
        erreur VARCHAR(300) NULL,
        rapport JSON NULL,
        categorie VARCHAR(10) NULL,
        diagnostic VARCHAR(200) NULL,
        etat VARCHAR(20) NULL,
        urgence VARCHAR(20) NULL,
        modele VARCHAR(60) NULL,
        jetons_entree INT NULL,
        jetons_sortie INT NULL,
        duree_ms INT NULL,
        masque TINYINT(1) NOT NULL DEFAULT 0,
        ${DATES},
        PRIMARY KEY (id),
        KEY idx_compte (id_user, createdAt),
        KEY idx_date (createdAt)`,
    __tbl_ecom_ia_questions: `
        id INT NOT NULL AUTO_INCREMENT,
        id_diagnostic INT NOT NULL,
        id_user INT NOT NULL,
        question VARCHAR(600) NOT NULL,
        reponse TEXT NULL,
        jetons_entree INT NULL,
        jetons_sortie INT NULL,
        ${DATES},
        PRIMARY KEY (id),
        KEY idx_diagnostic (id_diagnostic),
        KEY idx_compte (id_user, createdAt),
        KEY idx_date (createdAt)`,
    __tbl_ecom_ia_experts: `
        id INT NOT NULL AUTO_INCREMENT,
        type VARCHAR(20) NOT NULL,
        nom VARCHAR(120) NOT NULL,
        organisation VARCHAR(160) NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(160) NULL,
        adresse VARCHAR(200) NOT NULL,
        gps_latitude DECIMAL(10,7) NULL,
        gps_longitude DECIMAL(10,7) NULL,
        specialites VARCHAR(400) NULL,
        horaires VARCHAR(120) NULL,
        ${VALIDATION},
        ${DATES},
        PRIMARY KEY (id),
        KEY idx_statut (statut),
        KEY idx_propose (propose_par)`,
    __tbl_ecom_ia_traitements: `
        id INT NOT NULL AUTO_INCREMENT,
        nom VARCHAR(140) NOT NULL,
        categorie VARCHAR(10) NOT NULL,
        matiere_active VARCHAR(200) NOT NULL,
        cibles VARCHAR(400) NOT NULL,
        mode_emploi TEXT NOT NULL,
        precautions VARCHAR(800) NULL,
        conditionnement VARCHAR(120) NULL,
        fabricant VARCHAR(140) NULL,
        homologation VARCHAR(80) NULL,
        conservation VARCHAR(240) NULL,
        id_expert INT NULL,
        en_stock TINYINT(1) NOT NULL DEFAULT 1,
        ${VALIDATION},
        ${DATES},
        PRIMARY KEY (id),
        KEY idx_statut (statut),
        KEY idx_propose (propose_par)`,
};

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, colonnes] of Object.entries(TABLES)) {
        const [deja] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]);
        if (deja.length) { console.log(`--  : table ${table} existe déjà`); continue; }
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colonnes}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${table} créée`);
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
