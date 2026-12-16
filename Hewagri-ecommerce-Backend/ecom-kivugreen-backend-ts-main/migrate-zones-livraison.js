/**
 * Migration manuelle : zones de livraison ciblées et tarif transport
 * (model.zoneslivraison.ts, helper.transport.ts) + snapshot du transport
 * sur la livraison (model.livraisons.ts). Même convention que les autres
 * migrate-*.js : ce projet n'a pas d'outil de migration (SYNC_MODELS=false
 * en prod).
 *
 * Usage (développement) :
 *   node migrate-zones-livraison.js            # structure seulement
 *   node migrate-zones-livraison.js --exemples # + zones d'exemple si la table est vide
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-zones-livraison.js
 *
 * Sûr à relancer : CREATE TABLE IF NOT EXISTS, ALTER ignorant "colonne
 * déjà existante", exemples insérés uniquement dans une table vide.
 * IMPORTANT : les tarifs d'exemple sont FICTIFS - à ajuster dans l'admin
 * (Paramètres > Configuration > Zones de livraison) avant la mise en vente.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const CREATE_ZONES = `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_zoneslivraison\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`ville\` VARCHAR(255) NOT NULL,
  \`province\` VARCHAR(255) NULL,
  \`est_entrepot\` TINYINT(1) NOT NULL DEFAULT 0,
  \`nom_entrepot\` VARCHAR(255) NULL,
  \`adresse_entrepot\` VARCHAR(255) NULL,
  \`telephone\` VARCHAR(255) NULL,
  \`prix_kg\` FLOAT NOT NULL DEFAULT 0,
  \`forfait_entrepot\` FLOAT NULL,
  \`forfait_proximite\` FLOAT NULL,
  \`forfait_domicile\` FLOAT NULL,
  \`delai_min_jours\` INT NOT NULL DEFAULT 1,
  \`delai_max_jours\` INT NOT NULL DEFAULT 3,
  \`actif\` TINYINT(1) NOT NULL DEFAULT 1,
  \`ordre\` INT NOT NULL DEFAULT 0,
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const ALTER_COLONNES = [
    "ALTER TABLE `__tbl_ecom_livraisons` ADD COLUMN `id_zone` INT NULL",
    "ALTER TABLE `__tbl_ecom_livraisons` ADD COLUMN `zone_ville` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_livraisons` ADD COLUMN `service_livraison` VARCHAR(255) NULL",
    "ALTER TABLE `__tbl_ecom_livraisons` ADD COLUMN `poids_kg` FLOAT NULL",
    "ALTER TABLE `__tbl_ecom_livraisons` ADD COLUMN `detail_frais` JSON NULL",
];

// [ville, province, entrepot, nom_entrepot, adresse, prix_kg, forfait_entrepot, forfait_proximite, forfait_domicile, delai_min, delai_max, ordre]
const EXEMPLES = [
    ['Goma', 'Nord-Kivu', 1, 'Entrepôt de Goma', 'Goma - Entrepôt Central', 50, 0, 2000, 5000, 1, 2, 1],
    ['Bukavu', 'Sud-Kivu', 1, 'Entrepôt de Bukavu', 'Bukavu - Dépôt', 80, 0, 2500, 6000, 2, 4, 2],
    ['Beni', 'Nord-Kivu', 1, 'Entrepôt de Beni', 'Beni - Siège', 70, 0, 2000, 5000, 2, 3, 3],
    ['Butembo', 'Nord-Kivu', 0, null, null, 90, null, 3000, 7000, 3, 5, 4],
    ['Kinshasa', 'Kinshasa', 0, null, null, 250, null, 5000, 10000, 5, 10, 5],
];

async function migrer() {
    const connection = await mysql.createConnection({
        host: DB_HOST, port: DB_PORT, database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    });
    await connection.execute(CREATE_ZONES);
    console.log('OK  : table __tbl_ecom_zoneslivraison');
    for (const sql of ALTER_COLONNES) {
        try {
            await connection.execute(sql);
            console.log(`OK  : ${sql}`);
        } catch (error) {
            if (error && error.code === 'ER_DUP_FIELDNAME') console.log(`SKIP: colonne déjà présente (${sql})`);
            else throw error;
        }
    }
    if (process.argv.includes('--exemples')) {
        const [[{ n }]] = await connection.execute('SELECT COUNT(*) AS n FROM `__tbl_ecom_zoneslivraison` WHERE deletedAt IS NULL');
        if (Number(n) > 0) {
            console.log(`SKIP: ${n} zone(s) déjà configurée(s), aucun exemple inséré.`);
        } else {
            for (const z of EXEMPLES) {
                await connection.execute(
                    'INSERT INTO `__tbl_ecom_zoneslivraison` (ville, province, est_entrepot, nom_entrepot, adresse_entrepot, prix_kg, forfait_entrepot, forfait_proximite, forfait_domicile, delai_min_jours, delai_max_jours, ordre, actif, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,NOW(),NOW())',
                    z
                );
            }
            console.log(`OK  : ${EXEMPLES.length} zones d'exemple insérées (tarifs FICTIFS à ajuster dans l'admin).`);
        }
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
