/**
 * Migration manuelle : messages du formulaire « Nous contacter » de
 * l'e-commerce (model.messagescontact.ts, controller.contact.ts). Même
 * convention que les autres migrate-*.js.
 *
 * Usage (développement) :
 *   node migrate-messages-contact.js
 *
 * Usage (production - ne jamais mettre le mot de passe en dur ici) :
 *   DB_HOST=127.0.0.1 DB_NAME=EcomProd DB_USER=user_ecomProd \
 *   DB_PASSWORD=*** node migrate-messages-contact.js
 *
 * Sûr à relancer (CREATE TABLE IF NOT EXISTS). Notification par courriel :
 * CONTACT_SMTP_USER / CONTACT_SMTP_PASS dans le .env du backend.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_NAME = process.env.DB_NAME || 'kivugreen_dev';
const DB_USER = process.env.DB_USER || 'kgreen_dev_user';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

const CREATE = `CREATE TABLE IF NOT EXISTS \`__tbl_ecom_messages_contact\` (
  \`id\` INT NOT NULL AUTO_INCREMENT,
  \`nom\` VARCHAR(120) NOT NULL,
  \`email\` VARCHAR(160) NOT NULL,
  \`telephone\` VARCHAR(20) NULL,
  \`sujet\` VARCHAR(30) NOT NULL,
  \`message\` TEXT NOT NULL,
  \`statut\` VARCHAR(15) NOT NULL DEFAULT 'nouveau',
  \`email_envoye\` TINYINT(1) NOT NULL DEFAULT 0,
  \`ip\` VARCHAR(64) NULL,
  \`createdAt\` DATETIME NOT NULL,
  \`updatedAt\` DATETIME NOT NULL,
  \`deletedAt\` DATETIME NULL,
  PRIMARY KEY (\`id\`),
  KEY \`idx_contact_statut\` (\`statut\`, \`createdAt\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

async function migrer() {
    const connection = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME });
    console.log(`Connecté à ${DB_NAME}@${DB_HOST}:${DB_PORT}`);
    await connection.execute(CREATE);
    console.log('OK  : table __tbl_ecom_messages_contact');
    await connection.end();
}

migrer().then(() => process.exit(0)).catch((error) => {
    console.error('Migration échouée :', error.message);
    process.exit(1);
});
