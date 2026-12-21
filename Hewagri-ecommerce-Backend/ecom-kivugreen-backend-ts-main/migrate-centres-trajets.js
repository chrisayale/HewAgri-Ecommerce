/**
 * Migration manuelle : réseau logistique défini par l'administrateur
 * (model.centres.ts, controller.centres.ts).
 *   - table __tbl_ecom_centres          : centres de collecte, de récupération, de déchargement ;
 *   - table __tbl_ecom_trajets_reseau   : trajets centre → ville de livraison (délai, point de déchargement) ;
 *   - __tbl_ecom_cooperatives.id_centre_collecte : centre choisi par la coopérative (POS).
 *
 * À passer AVANT de déployer le code qui lit ces tables. Sûr à relancer :
 * rien n'est créé deux fois, aucune donnée n'est modifiée.
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=... DB_USER=... DB_PASSWORD=*** node migrate-centres-trajets.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const TABLES = {
    __tbl_ecom_centres: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_centres\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`nom\` VARCHAR(120) NOT NULL,
  \`type\` VARCHAR(20) NOT NULL DEFAULT 'collecte',
  \`ville\` VARCHAR(120) NOT NULL,
  \`province\` VARCHAR(80) NULL,
  \`adresse\` VARCHAR(255) NOT NULL,
  \`telephone\` VARCHAR(30) NULL,
  \`actif\` TINYINT(1) NOT NULL DEFAULT 1,
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`),
  KEY \`idx_centres_ville\` (\`ville\`, \`actif\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    __tbl_ecom_trajets_reseau: `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_trajets_reseau\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`id_centre_depart\` INT NOT NULL,
  \`id_zone_arrivee\` INT NOT NULL,
  \`id_centre_arrivee\` INT NULL,
  \`delai\` INT NOT NULL DEFAULT 1,
  \`delai_unite\` VARCHAR(10) NOT NULL DEFAULT 'jour',
  \`actif\` TINYINT(1) NOT NULL DEFAULT 1,
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`),
  KEY \`idx_trajets_reseau_arrivee\` (\`id_zone_arrivee\`, \`actif\`),
  KEY \`idx_trajets_reseau_depart\` (\`id_centre_depart\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
};

const COLONNES = [
    ['__tbl_ecom_cooperatives', 'id_centre_collecte', 'INT NULL'],
];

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
