/**
 * Migration manuelle : articles du blog de l'e-commerce (model.blog.ts,
 * controller.blog.ts). Même convention que les autres migrate-*.js.
 *
 * Usage (développement) :
 *   node migrate-blog.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-blog.js
 *
 * Sûr à relancer (CREATE TABLE IF NOT EXISTS). Le blog démarre vide : les
 * articles s'écrivent dans l'admin (Paramètres > Blog).
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const CREATE = `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_blog_articles\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`titre\` VARCHAR(200) NOT NULL,
  \`slug\` VARCHAR(120) NOT NULL,
  \`categorie\` VARCHAR(30) NOT NULL,
  \`resume\` VARCHAR(400) NOT NULL,
  \`contenu\` MEDIUMTEXT NOT NULL,
  \`image\` VARCHAR(255) NULL,
  \`auteur\` VARCHAR(120) NULL,
  \`statut\` VARCHAR(15) NOT NULL DEFAULT 'brouillon',
  \`publie_le\` DATETIME NULL,
  \`createdby\` INT NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uniq_blog_slug\` (\`slug\`),
  KEY \`idx_blog_publication\` (\`statut\`, \`categorie\`, \`publie_le\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    await connection.execute(CREATE);
    console.log('OK  : table __tbl_ecom_blog_articles');
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
