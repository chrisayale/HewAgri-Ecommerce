/**
 * Migration manuelle : semences et produits phytosanitaires (controller.intrants.ts).
 *   - 7 tables : catégories, produits, semenciers, offres, commandes, lignes, paiements ;
 *   - rôle 11 « semencier » ;
 *   - catégories, 214 variétés du catalogue SENASEM 2019 avec leurs photos
 *     (catalogues/senasem-2019.json) et fiches phytosanitaires de départ.
 * Rien n'est mis en vente : l'administration choisit (page « Semences & phyto »).
 *
 * À passer AVANT de déployer le code. Sûr à relancer : un produit déjà présent
 * (même supprimé ou modifié dans l'administration) n'est pas touché.
 * Usage : node migrate-intrants.js   (lit .env : DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const PHYTO = require('./catalogues/phytosanitaires');

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const DOSSIER_IMAGES = process.env.DOSSIER_IMAGES || path.join(__dirname, 'src/__assets/as_assets');
const DATES = 'createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL';
const TABLES = {
    __tbl_ecom_intrants_categories: `id INT NOT NULL AUTO_INCREMENT, famille VARCHAR(20) NOT NULL, nom VARCHAR(80) NOT NULL, slug VARCHAR(90) NOT NULL, description VARCHAR(400) NULL,
        ordre INT NOT NULL DEFAULT 0, actif TINYINT(1) NOT NULL DEFAULT 1, ${DATES}, PRIMARY KEY (id), UNIQUE KEY uniq_slug (slug)`,
    __tbl_ecom_intrants: `id INT NOT NULL AUTO_INCREMENT, famille VARCHAR(20) NOT NULL, id_categorie INT NOT NULL, nom VARCHAR(140) NOT NULL, code VARCHAR(80) NULL, slug VARCHAR(160) NOT NULL,
        type_variete VARCHAR(120) NULL, resume VARCHAR(400) NULL, fiche JSON NULL, images JSON NULL, source VARCHAR(200) NULL, matiere_active VARCHAR(200) NULL, classe_toxicite VARCHAR(4) NULL,
        numero_homologation VARCHAR(80) NULL, homologation_expire_le DATE NULL, en_vente TINYINT(1) NOT NULL DEFAULT 0, ${DATES}, deletedAt DATETIME NULL,
        PRIMARY KEY (id), UNIQUE KEY uniq_slug (slug), KEY idx_categorie (id_categorie), KEY idx_vente (en_vente, famille)`,
    __tbl_ecom_semenciers: `id INT NOT NULL AUTO_INCREMENT, nom VARCHAR(120) NOT NULL, structure VARCHAR(30) NOT NULL, contact_nom VARCHAR(120) NULL, phone VARCHAR(20) NOT NULL, email VARCHAR(160) NULL,
        id_province INT NULL, id_territoire INT NULL, adresse VARCHAR(200) NULL, presentation VARCHAR(600) NULL, numero_agrement VARCHAR(120) NULL, vend_semences TINYINT(1) NOT NULL DEFAULT 0,
        vend_phyto TINYINT(1) NOT NULL DEFAULT 0, taux_commission DECIMAL(5,2) NOT NULL DEFAULT 0, statut VARCHAR(20) NOT NULL DEFAULT 'en_attente', motif_rejet VARCHAR(500) NULL, id_user INT NULL,
        demande_par INT NULL, traite_par INT NULL, date_traitement DATETIME NULL, ${DATES}, PRIMARY KEY (id), UNIQUE KEY uniq_user (id_user), KEY idx_phone (phone), KEY idx_statut (statut)`,
    __tbl_ecom_intrants_offres: `id INT NOT NULL AUTO_INCREMENT, id_semencier INT NOT NULL, id_intrant INT NOT NULL, contenance DECIMAL(10,3) NOT NULL, unite VARCHAR(12) NOT NULL, prix DECIMAL(15,2) NOT NULL,
        devise VARCHAR(3) NOT NULL, stock INT NOT NULL DEFAULT 0, classe_semence VARCHAR(20) NULL, taux_germination DECIMAL(5,2) NULL, numero_certificat VARCHAR(80) NULL, numero_lot VARCHAR(80) NOT NULL,
        date_production DATE NULL, date_expiration DATE NULL, en_ligne TINYINT(1) NOT NULL DEFAULT 1, suspendue TINYINT(1) NOT NULL DEFAULT 0, motif_suspension VARCHAR(500) NULL, ${DATES}, deletedAt DATETIME NULL,
        PRIMARY KEY (id), KEY idx_intrant (id_intrant), KEY idx_semencier (id_semencier)`,
    __tbl_ecom_intrants_commandes: `id INT NOT NULL AUTO_INCREMENT, reference VARCHAR(30) NOT NULL, id_semencier INT NOT NULL, id_user INT NULL, acheteur_nom VARCHAR(120) NOT NULL, acheteur_phone VARCHAR(20) NOT NULL,
        remise VARCHAR(12) NOT NULL, adresse VARCHAR(300) NULL, total DECIMAL(15,2) NOT NULL, devise VARCHAR(3) NOT NULL, taux_commission DECIMAL(5,2) NOT NULL DEFAULT 0, commission DECIMAL(15,2) NOT NULL DEFAULT 0,
        statut VARCHAR(20) NOT NULL DEFAULT 'a_payer', stock_insuffisant TINYINT(1) NOT NULL DEFAULT 0, motif_annulation VARCHAR(500) NULL, date_paiement DATETIME NULL, date_livraison DATETIME NULL,
        verse_le DATETIME NULL, versement_reference VARCHAR(120) NULL, ${DATES}, PRIMARY KEY (id), UNIQUE KEY uniq_reference (reference), KEY idx_semencier (id_semencier, statut)`,
    __tbl_ecom_intrants_lignes: `id INT NOT NULL AUTO_INCREMENT, id_commande INT NOT NULL, id_offre INT NOT NULL, id_intrant INT NOT NULL, nom VARCHAR(140) NOT NULL, famille VARCHAR(20) NOT NULL,
        conditionnement VARCHAR(60) NOT NULL, numero_lot VARCHAR(80) NULL, qte INT NOT NULL, prix_unitaire DECIMAL(15,2) NOT NULL, total DECIMAL(15,2) NOT NULL, ${DATES}, PRIMARY KEY (id), KEY idx_commande (id_commande)`,
    __tbl_ecom_intrants_paiements: `id INT NOT NULL AUTO_INCREMENT, id_commande INT NOT NULL, reference VARCHAR(30) NOT NULL, montant DECIMAL(15,2) NOT NULL, devise VARCHAR(3) NOT NULL, telephone VARCHAR(20) NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'en_attente', date_paiement DATETIME NULL, ${DATES}, PRIMARY KEY (id), UNIQUE KEY uniq_reference (reference), KEY idx_commande (id_commande, statut)`,
};
const CULTURES = {
    'Maïs': 'Zea mays', Riz: 'Oryza sativa', Haricot: 'Phaseolus vulgaris', Arachide: 'Arachis hypogaea', 'Niébé': 'Vigna unguiculata', Soja: 'Glycine max',
    Manioc: 'Manihot esculenta', 'Patate douce': 'Ipomoea batatas', 'Pomme de terre': 'Solanum tuberosum', Bananier: 'Musa',
};
const slugifier = (v) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

/** « Cycle 135-140 jours · 7.000 - 7.500 kg/ha en milieu contrôlé », tel qu'écrit dans le catalogue. */
function resume(v) {
    const lire = (...noms) => { for (const s of v.fiche) for (const l of s.lignes) if (noms.includes(l.label)) return l.valeur; return null; };
    const cycle = lire('Durée semis-maturité (cycle)', 'Durée à la maturité', 'Cycle végétatif', 'Cycle cultural');
    const rendement = lire('Milieu contrôlé', 'Rendement moyen'), regime = lire('Poids du régime');
    return [cycle && `Cycle ${cycle}`, rendement ? `${rendement} en milieu contrôlé` : regime && `régime de ${regime}`].filter(Boolean).join(' · ').slice(0, 400) || null;
}

async function migrer() {
    const c = await mysql.createConnection({ host: DB_HOST, port: parseInt(DB_PORT, 10), user: DB_USER, password: DB_PASSWORD, database: DB_NAME, charset: 'utf8mb4' });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, colonnes] of Object.entries(TABLES)) {
        const [deja] = await c.execute('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [DB_NAME, table]);
        if (deja.length) { console.log(`--  : table ${table} existe déjà`); continue; }
        await c.execute(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colonnes}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        console.log(`OK  : table ${table} créée`);
    }
    const [role] = await c.execute('SELECT role FROM __tbl_ecom_roles WHERE id = 11');
    if (role.length) console.log(`--  : rôle 11 existe déjà (${role[0].role})`);
    else {
        const [cols] = await c.execute("SELECT COLUMN_NAME n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = '__tbl_ecom_roles' AND COLUMN_NAME IN ('createdAt', 'updatedAt')", [DB_NAME]);
        const dates = cols.map((x) => x.n);
        await c.execute(`INSERT INTO __tbl_ecom_roles (${['id', 'role', 'description', ...dates].join(', ')}) VALUES (11, 'semencier', 'Semencier (semences et produits phytosanitaires)'${', NOW()'.repeat(dates.length)})`);
        console.log('OK  : rôle 11 semencier ajouté');
    }

    const catalogue = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalogues/senasem-2019.json'), 'utf8'));
    await c.beginTransaction();
    const categorie = async (famille, nom, description, ordre) => {
        const slug = slugifier(nom), [x] = await c.execute('SELECT id FROM __tbl_ecom_intrants_categories WHERE slug = ?', [slug]);
        if (x.length) return x[0].id;
        return (await c.execute('INSERT INTO __tbl_ecom_intrants_categories (famille, nom, slug, description, ordre, actif, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())', [famille, nom, slug, description, ordre]))[0].insertId;
    };
    let ajoutes = 0, presents = 0, photos = 0;
    const ajouter = async (p) => {
        const [x] = await c.execute('SELECT id FROM __tbl_ecom_intrants WHERE slug = ?', [p.slug]);
        if (x.length) { presents++; return; }
        const cles = Object.keys(p);
        await c.execute(`INSERT INTO __tbl_ecom_intrants (${cles.join(', ')}, en_vente, createdAt, updatedAt) VALUES (${cles.map(() => '?').join(', ')}, 0, NOW(), NOW())`, cles.map((k) => (p[k] && typeof p[k] === 'object' ? JSON.stringify(p[k]) : p[k] ?? null)));
        ajoutes++;
    };
    const ids = {};
    for (const [i, [nom, latin]] of Object.entries(CULTURES).entries()) ids[nom] = await categorie('semence', nom, `${latin} : variétés du catalogue national.`, i + 1);
    for (const [i, [nom, texte]] of Object.entries(PHYTO.CATEGORIES).entries()) ids[nom] = await categorie('phyto', nom, texte, 20 + i);
    for (const v of catalogue.varietes) {
        for (const f of v.photos) {
            const dest = path.join(DOSSIER_IMAGES, f);
            if (!fs.existsSync(dest)) { fs.copyFileSync(path.join(__dirname, 'catalogues/photos', f), dest); photos++; }
        }
        await ajouter({
            famille: 'semence', id_categorie: ids[v.culture], nom: v.nom.slice(0, 140), code: v.code && v.code !== v.nom ? v.code.slice(0, 80) : null, slug: v.slug, type_variete: v.type || null, resume: resume(v),
            fiche: v.fiche.map((s) => (s.titre === 'Identification' && v.annee ? { ...s, lignes: [...s.lignes, { label: "Année d'inscription au catalogue national", valeur: String(v.annee) }] } : s)),
            images: v.photos.map((f) => `__assets/as_assets/${f}`), source: `${catalogue.source}, page ${v.page} du répertoire`,
        });
    }
    for (const p of PHYTO.PRODUITS) {
        await ajouter({ famille: 'phyto', id_categorie: ids[p.categorie], nom: p.nom, slug: slugifier(`${p.categorie} ${p.nom}`), resume: p.resume, fiche: p.fiche, images: [], source: 'Classe de danger : OMS 2019', matiere_active: p.matiere_active, classe_toxicite: p.classe_toxicite });
    }
    await c.commit();
    console.log(`OK  : ${ajoutes} produit(s) ajouté(s), ${presents} déjà présent(s), ${photos} photo(s) copiée(s). Rien n'est mis en vente.`);
    await c.end();
}

migrer().then(() => process.exit(0)).catch((e) => { console.error('Migration échouée :', e.message); process.exit(1); });
