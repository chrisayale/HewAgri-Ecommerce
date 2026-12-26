/**
 * Migration manuelle : ventes directes des coopératives au comptoir (POS)
 * (model.ventesdirectes.ts, controller.ventesdirectes.ts).
 *   - table __tbl_ecom_ventesdirectes ;
 *   - table __tbl_ecom_ventesdirectes_lignes.
 *
 * Sûr à relancer : rien n'est créé deux fois, aucune donnée n'est modifiée.
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=... DB_USER=... DB_PASSWORD=*** node migrate-ventes-directes.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const TABLES = {
    __tbl_ecom_ventesdirectes: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_ventesdirectes\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`reference\` VARCHAR(20) NULL,
  \`cle_client\` VARCHAR(60) NOT NULL,
  \`id_cooperative\` INT NOT NULL,
  \`id_vendeur\` INT NULL,
  \`client_nom\` VARCHAR(120) NULL,
  \`client_phone\` VARCHAR(30) NULL,
  \`mode\` VARCHAR(15) NOT NULL,
  \`currency\` VARCHAR(3) NOT NULL,
  \`total\` DECIMAL(16,2) NOT NULL,
  \`taux_change\` DECIMAL(12,2) NULL,
  \`montant_recu\` DECIMAL(16,2) NULL,
  \`monnaie_rendue\` DECIMAL(16,2) NULL,
  \`operateur\` VARCHAR(40) NULL,
  \`compte_numero\` VARCHAR(30) NULL,
  \`numero_transaction\` VARCHAR(60) NULL,
  \`statut\` VARCHAR(10) NOT NULL DEFAULT 'validee',
  \`motif_annulation\` VARCHAR(255) NULL,
  \`annulee_par\` INT NULL,
  \`annulee_le\` DATETIME NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uniq_vente_directe_reference\` (\`reference\`),
  UNIQUE KEY \`uniq_vente_directe_cle\` (\`id_cooperative\`, \`cle_client\`),
  KEY \`idx_vente_directe_periode\` (\`id_cooperative\`, \`createdAt\`),
  KEY \`idx_vente_directe_transaction\` (\`id_cooperative\`, \`numero_transaction\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    __tbl_ecom_ventesdirectes_lignes: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_ventesdirectes_lignes\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`id_vente\` INT NOT NULL,
  \`id_cooperative\` INT NOT NULL,
  \`id_produit\` INT NOT NULL,
  \`produit\` VARCHAR(160) NOT NULL,
  \`unite\` VARCHAR(60) NULL,
  \`qte\` INT NOT NULL,
  \`prix_unitaire\` DECIMAL(16,2) NOT NULL,
  \`total\` DECIMAL(16,2) NOT NULL,
  \`lots\` JSON NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`idx_vente_directe_ligne_vente\` (\`id_vente\`),
  KEY \`idx_vente_directe_ligne_produit\` (\`id_cooperative\`, \`id_produit\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
};

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    for (const [table, sql] of Object.entries(TABLES)) {
        await connection.execute(sql);
        console.log(`OK  : table ${table}`);
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
