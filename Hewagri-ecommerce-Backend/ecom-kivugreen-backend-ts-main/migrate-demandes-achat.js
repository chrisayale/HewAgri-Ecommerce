/**
 * Migration manuelle : demandes d'achat des clients et offres des coopératives
 * (model.demandesachat.ts, controller.demandesachat.ts).
 *   - table __tbl_ecom_demandes_achat ;
 *   - table __tbl_ecom_offres_demande (une offre par coopérative et par demande) ;
 *   - __tbl_ecom_cooperatives.demandes_vues_le : dernière consultation dans le POS (badge « nouvelles »).
 *
 * Sûr à relancer : rien n'est créé deux fois, aucune donnée n'est modifiée.
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=... DB_USER=... DB_PASSWORD=*** node migrate-demandes-achat.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const TABLES = {
    __tbl_ecom_demandes_achat: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_demandes_achat\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`reference\` VARCHAR(20) NULL,
  \`id_client\` INT NOT NULL,
  \`client_nom\` VARCHAR(120) NOT NULL,
  \`client_phone\` VARCHAR(30) NULL,
  \`id_produit\` INT NULL,
  \`produit\` VARCHAR(160) NOT NULL,
  \`description\` VARCHAR(500) NULL,
  \`quantite\` DECIMAL(14,2) NOT NULL,
  \`unite\` VARCHAR(20) NOT NULL,
  \`prix_unitaire\` DECIMAL(14,2) NOT NULL,
  \`devise\` VARCHAR(3) NOT NULL DEFAULT 'CDF',
  \`id_zone\` INT NULL,
  \`lieu_livraison\` VARCHAR(120) NOT NULL,
  \`adresse_livraison\` VARCHAR(255) NULL,
  \`conditions_livraison\` VARCHAR(30) NOT NULL,
  \`date_livraison\` DATE NULL,
  \`conditions_paiement\` VARCHAR(20) NOT NULL,
  \`acompte_pct\` INT NULL,
  \`delai_paiement_jours\` INT NULL,
  \`modes_paiement\` VARCHAR(120) NOT NULL DEFAULT '[]',
  \`date_limite\` DATETIME NOT NULL,
  \`statut\` VARCHAR(15) NOT NULL DEFAULT 'ouverte',
  \`id_offre_retenue\` INT NULL,
  \`nb_notifies\` INT NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uniq_demandes_achat_reference\` (\`reference\`),
  KEY \`idx_demandes_achat_statut\` (\`statut\`, \`date_limite\`),
  KEY \`idx_demandes_achat_client\` (\`id_client\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    __tbl_ecom_offres_demande: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_offres_demande\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`id_demande\` INT NOT NULL,
  \`id_cooperative\` INT NOT NULL,
  \`quantite\` DECIMAL(14,2) NOT NULL,
  \`prix_unitaire\` DECIMAL(14,2) NOT NULL,
  \`delai_livraison_jours\` INT NOT NULL,
  \`message\` VARCHAR(500) NULL,
  \`statut\` VARCHAR(15) NOT NULL DEFAULT 'envoyee',
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uniq_offre_demande_cooperative\` (\`id_demande\`, \`id_cooperative\`),
  KEY \`idx_offres_cooperative\` (\`id_cooperative\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
};

const COLONNES = [['__tbl_ecom_cooperatives', 'demandes_vues_le', 'DATETIME NULL']];

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, sql] of Object.entries(TABLES)) {
        await connection.execute(sql);
        console.log(`OK  : table ${table}`);
    }
    for (const [table, nom, definition] of COLONNES) {
        const [existe] = await connection.execute(
            'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?', [DB_NAME, table, nom]
        );
        if (existe.length) { console.log(`--  : ${table}.${nom} existe déjà`); continue; }
        await connection.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${nom}\` ${definition}`);
        console.log(`OK  : ${table}.${nom} ajoutée`);
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
