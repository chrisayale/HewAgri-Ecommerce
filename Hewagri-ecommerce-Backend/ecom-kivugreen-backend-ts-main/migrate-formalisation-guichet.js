/**
 * Migration manuelle : formalisation des coopératives auprès du Guichet unique
 * (voir controller.formalisation.ts, model.formalisation.ts).
 *   - table __tbl_ecom_demandes_formalisation : demandes des coopératives ;
 *   - table __tbl_ecom_agents_guichet         : comptes des agents du Guichet ;
 *   - rôle 9 « guichet_unique » dans __tbl_ecom_roles.
 * Les statuts des documents (en_attente / valide / rejete) vivent dans la
 * colonne JSON __tbl_ecom_cooperatives.documents : aucune colonne à ajouter.
 *
 * À passer AVANT de déployer le code. Sûr à relancer (CREATE TABLE IF NOT
 * EXISTS, rôle inséré seulement s'il manque).
 *
 * Usage : node migrate-formalisation-guichet.js   (lit .env : DB_HOST,
 * DB_NAME, DB_USER, DB_PASSWORD - ne jamais mettre le mot de passe en dur).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const TABLES = {
    __tbl_ecom_demandes_formalisation: `
        id INT NOT NULL AUTO_INCREMENT,
        reference VARCHAR(30) NULL,
        TblEcomCooperativeId INT NOT NULL,
        documents_demandes JSON NOT NULL,
        forme_juridique_visee VARCHAR(30) NULL,
        message TEXT NULL,
        statut VARCHAR(30) NOT NULL DEFAULT 'soumise',
        motif TEXT NULL,
        historique JSON NULL,
        demande_par INT NULL,
        agent_id INT NULL,
        date_prise_en_charge DATETIME NULL,
        date_cloture DATETIME NULL,
        createdAt DATETIME NOT NULL,
        updatedAt DATETIME NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uniq_reference (reference),
        KEY idx_coop_statut (TblEcomCooperativeId, statut),
        KEY idx_statut (statut)`,
    __tbl_ecom_agents_guichet: `
        id INT NOT NULL AUTO_INCREMENT,
        TblEcomUserId INT NOT NULL,
        service VARCHAR(160) NOT NULL,
        fonction VARCHAR(120) NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'actif',
        cree_par INT NULL,
        createdAt DATETIME NOT NULL,
        updatedAt DATETIME NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uniq_user (TblEcomUserId)`,
};

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, colonnes] of Object.entries(TABLES)) {
        const [existe] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]);
        if (existe.length) { console.log(`--  : table ${table} existe déjà`); continue; }
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colonnes}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${table} créée`);
    }
    const [role] = await c.execute('SELECT id, role FROM __tbl_ecom_roles WHERE id = 9');
    if (role.length) {
        console.log(`--  : rôle 9 existe déjà (${role[0].role})`);
    } else {
        const [cols] = await c.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = '__tbl_ecom_roles'", [DB_NAME]);
        const noms = cols.map((x) => x.COLUMN_NAME);
        const champs = ['id', 'role', 'description'];
        const valeurs = [9, 'guichet_unique', 'Agent du Guichet unique (formalisation des coopératives)'];
        if (noms.includes('createdAt')) { champs.push('createdAt'); valeurs.push(new Date()); }
        if (noms.includes('updatedAt')) { champs.push('updatedAt'); valeurs.push(new Date()); }
        await c.execute(`INSERT INTO __tbl_ecom_roles (${champs.join(', ')}) VALUES (${champs.map(() => '?').join(', ')})`, valeurs);
        console.log('OK  : rôle 9 guichet_unique ajouté');
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
