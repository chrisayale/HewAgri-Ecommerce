/**
 * Migration manuelle : catalogue des emballages de vente en gros
 * (model.emballages.ts) + rattachement d'un produit à son emballage
 * (Produits.id_emballage) + tarif de transport par emballage et par zone
 * (ZonesLivraison.tarifs_emballage). Même convention que les autres migrate-*.js.
 *
 * Usage (développement) :
 *   node migrate-emballages.js            # structure seulement
 *   node migrate-emballages.js --exemples # + sacs à bande d'exemple si la table est vide
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-emballages.js
 *
 * Sûr à relancer. IMPORTANT : dimensions et capacités d'exemple à VÉRIFIER
 * dans l'admin (Paramètres > Configuration > Emballages).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const CREATE = `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_emballages\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`nom\` VARCHAR(120) NOT NULL,
  \`type\` VARCHAR(30) NOT NULL DEFAULT 'sac',
  \`repere\` VARCHAR(80) NULL,
  \`couleur\` VARCHAR(9) NULL,
  \`longueur_cm\` FLOAT NULL,
  \`largeur_cm\` FLOAT NULL,
  \`hauteur_cm\` FLOAT NULL,
  \`capacite_kg\` FLOAT NOT NULL,
  \`materiau\` VARCHAR(120) NULL,
  \`description\` VARCHAR(500) NULL,
  \`image\` VARCHAR(255) NULL,
  \`actif\` TINYINT(1) NOT NULL DEFAULT 1,
  \`ordre\` INT NOT NULL DEFAULT 0,
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const ALTERS = [
    'ALTER TABLE `__tbl_ecom_produits` ADD COLUMN `id_emballage` INT NULL',
    // Transport payé par emballage : { id_emballage: prix CDF par sac } par zone.
    'ALTER TABLE `__tbl_ecom_zoneslivraison` ADD COLUMN `tarifs_emballage` JSON NULL',
];

// nom, type, repere, couleur, longueur, largeur, capacite_kg, materiau, description, ordre
// Seule la capacité du sac bande rouge (170 kg, pomme de terre) vient du métier ;
// le reste est à confirmer.
const EXEMPLES = [
    ['Sac bande rouge', 'sac', 'Bande rouge', '#d62828', 70, 120, 170, 'Polypropylène tissé', 'Grand sac de gros, référence du marché pour la pomme de terre.', 1],
    ['Sac bande bleue', 'sac', 'Bande bleue', '#1d4ed8', 65, 105, 120, 'Polypropylène tissé', 'Sac de gros intermédiaire.', 2],
    ['Sac bande jaune', 'sac', 'Bande jaune', '#eab308', 55, 90, 80, 'Polypropylène tissé', 'Sac de gros petit format.', 3],
];

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    await connection.execute(CREATE);
    console.log('OK  : table __tbl_ecom_emballages');
    for (const sql of ALTERS) {
        try {
            await connection.execute(sql);
            console.log(`OK  : ${sql}`);
        } catch (error) {
            if (error && error.code === 'ER_DUP_FIELDNAME') console.log(`SKIP: colonne déjà présente (${sql})`);
            else throw error;
        }
    }
    if (process.argv.includes('--exemples')) {
        const [[{ n }]] = await connection.execute('SELECT COUNT(*) AS n FROM `__tbl_ecom_emballages` WHERE deletedAt IS NULL');
        if (Number(n) > 0) {
            console.log(`SKIP: ${n} emballage(s) déjà configuré(s), aucun exemple inséré.`);
        } else {
            for (const e of EXEMPLES) {
                await connection.execute(
                    'INSERT INTO `__tbl_ecom_emballages` (nom, type, repere, couleur, longueur_cm, largeur_cm, capacite_kg, materiau, description, ordre, actif, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,1,NOW(),NOW())',
                    e
                );
            }
            console.log(`OK  : ${EXEMPLES.length} sacs d'exemple insérés (dimensions/capacités à vérifier dans l'admin).`);
        }
    }
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
