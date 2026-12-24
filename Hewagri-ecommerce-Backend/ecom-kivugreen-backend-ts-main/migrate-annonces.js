/**
 * Migration manuelle : espace annonceur (controller.annonces.ts, model.annonces.ts).
 *   - __tbl_ecom_annonceurs          : demandes et comptes des annonceurs ;
 *   - __tbl_ecom_annonces            : parcelles et matériel, à vendre ou à louer ;
 *   - __tbl_ecom_tarifs_visibilite   : prix des périodes de visibilité ;
 *   - __tbl_ecom_paiements_annonces  : paiements des périodes ;
 *   - rôle 10 « annonceur » dans __tbl_ecom_roles.
 * Les durées 1, 2 et 3 mois sont créées SANS prix et désactivées : le prix se
 * fixe dans l'administration (Annonces > Tarifs de visibilité).
 *
 * À passer AVANT de déployer le code. Sûr à relancer.
 * Usage : node migrate-annonces.js   (lit .env : DB_HOST, DB_PORT, DB_NAME,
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
const TABLES = {
    __tbl_ecom_annonceurs: `
        id INT NOT NULL AUTO_INCREMENT,
        nom VARCHAR(120) NOT NULL,
        contact_nom VARCHAR(120) NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(160) NULL,
        adresse VARCHAR(200) NULL,
        activite VARCHAR(600) NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'en_attente',
        motif_rejet VARCHAR(500) NULL,
        id_user INT NULL,
        demande_par INT NULL,
        traite_par INT NULL,
        date_traitement DATETIME NULL,
        ${DATES},
        PRIMARY KEY (id),
        UNIQUE KEY uniq_user (id_user),
        KEY idx_phone (phone),
        KEY idx_statut (statut)`,
    __tbl_ecom_annonces: `
        id INT NOT NULL AUTO_INCREMENT,
        reference VARCHAR(30) NULL,
        id_annonceur INT NOT NULL,
        type VARCHAR(20) NOT NULL,
        operation VARCHAR(20) NOT NULL,
        titre VARCHAR(140) NOT NULL,
        description TEXT NULL,
        prix DECIMAL(15,2) NOT NULL,
        devise VARCHAR(3) NOT NULL,
        negociable TINYINT(1) NOT NULL DEFAULT 0,
        tarifs_location JSON NULL,
        id_province INT NULL,
        id_territoire INT NULL,
        adresse VARCHAR(200) NULL,
        phone_contact VARCHAR(20) NULL,
        whatsapp TINYINT(1) NOT NULL DEFAULT 0,
        superficie_ha DECIMAL(12,4) NULL,
        superficie_mesuree TINYINT(1) NOT NULL DEFAULT 0,
        gps_polygone JSON NULL,
        perimetre_m DECIMAL(12,2) NULL,
        gps_latitude DECIMAL(10,7) NULL,
        gps_longitude DECIMAL(10,7) NULL,
        cultures JSON NULL,
        culture_autre VARCHAR(160) NULL,
        categorie_materiel VARCHAR(30) NULL,
        details JSON NULL,
        images JSON NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'brouillon',
        motif_suspension VARCHAR(500) NULL,
        conclue TINYINT(1) NOT NULL DEFAULT 0,
        date_publication DATETIME NULL,
        date_expiration DATETIME NULL,
        vues INT NOT NULL DEFAULT 0,
        ${DATES},
        deletedAt DATETIME NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uniq_reference (reference),
        KEY idx_annonceur (id_annonceur),
        KEY idx_visible (statut, conclue, date_expiration, type, operation)`,
    __tbl_ecom_tarifs_visibilite: `
        id INT NOT NULL AUTO_INCREMENT,
        mois INT NOT NULL,
        prix DECIMAL(15,2) NOT NULL DEFAULT 0,
        devise VARCHAR(3) NOT NULL DEFAULT 'USD',
        actif TINYINT(1) NOT NULL DEFAULT 0,
        ${DATES},
        PRIMARY KEY (id),
        UNIQUE KEY uniq_mois (mois)`,
    __tbl_ecom_paiements_annonces: `
        id INT NOT NULL AUTO_INCREMENT,
        id_annonce INT NOT NULL,
        id_annonceur INT NOT NULL,
        reference VARCHAR(30) NOT NULL,
        mois INT NOT NULL,
        prix DECIMAL(15,2) NOT NULL,
        devise VARCHAR(3) NOT NULL,
        telephone VARCHAR(20) NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'en_attente',
        date_paiement DATETIME NULL,
        debut DATETIME NULL,
        fin DATETIME NULL,
        ${DATES},
        PRIMARY KEY (id),
        UNIQUE KEY uniq_reference (reference),
        KEY idx_annonce (id_annonce, statut),
        KEY idx_annonceur (id_annonceur)`,
};

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    const existe = async (table) => (await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]))[0].length > 0;
    for (const [table, colonnes] of Object.entries(TABLES)) {
        if (await existe(table)) { console.log(`--  : table ${table} existe déjà`); continue; }
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colonnes}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${table} créée`);
    }

    const [[{ total }]] = await c.execute('SELECT COUNT(*) AS total FROM __tbl_ecom_tarifs_visibilite');
    if (total) console.log(`--  : ${total} durée(s) de visibilité déjà présente(s)`);
    else {
        await c.execute("INSERT INTO __tbl_ecom_tarifs_visibilite (mois, prix, devise, actif, createdAt, updatedAt) VALUES (1, 0, 'USD', 0, NOW(), NOW()), (2, 0, 'USD', 0, NOW(), NOW()), (3, 0, 'USD', 0, NOW(), NOW())");
        console.log('OK  : durées 1, 2 et 3 mois créées, SANS prix (à fixer dans l’administration)');
    }

    const [role] = await c.execute('SELECT id, role FROM __tbl_ecom_roles WHERE id = 10');
    if (role.length) console.log(`--  : rôle 10 existe déjà (${role[0].role})`);
    else {
        const [cols] = await c.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = '__tbl_ecom_roles'", [DB_NAME]);
        const noms = cols.map((x) => x.COLUMN_NAME);
        const champs = ['id', 'role', 'description'];
        const valeurs = [10, 'annonceur', 'Annonceur (parcelles et matériel agricole à vendre ou à louer)'];
        if (noms.includes('createdAt')) { champs.push('createdAt'); valeurs.push(new Date()); }
        if (noms.includes('updatedAt')) { champs.push('updatedAt'); valeurs.push(new Date()); }
        await c.execute(`INSERT INTO __tbl_ecom_roles (${champs.join(', ')}) VALUES (${champs.map(() => '?').join(', ')})`, valeurs);
        console.log('OK  : rôle 10 annonceur ajouté');
    }
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
