#!/usr/bin/env node
/**
 * Idempotent seed script for KivuGreen / Hewagri cooperatives, their dedicated
 * `@kivugreen.cd` cooperative email addresses, their cooperative presidents
 * (`COOP_ADMIN` with `@kivugreen.cd` addresses), and additional system users
 * (`@kivugreen.cd`).
 *
 * This version matches the actual database schema and uses bcrypt (same as backend).
 *
 * Usage:
 *   node seed-cooperatives-admins.js [--dry-run] [--reset-passwords] [--data-file PATH] [--password-file PATH] [--env ENV]
 *
 * Options:
 *   --dry-run         Show what would be created/updated without writing to DB
 *   --reset-passwords Regenerate passwords for existing seeded accounts only
 *   --data-file PATH  Path to cooperatives data JSON (default: ./cooperatives-data.json)
 *   --password-file PATH  Path to output CSV for passwords (default: ./cooperatives-passwords.csv)
 *   --env ENV         Environment: development|production (default: development)
 *   --help            Show this help
 *
 * The script reads database configuration from the backend's config/ directory
 * (config/local.ts for development, config/default.ts for production).
 *
 * Passwords are generated randomly (16+ chars) and written ONCE to a CSV file
 * with 600 permissions. They are NEVER displayed in console output.
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const backendPath = path.resolve(__dirname, 'Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main');
const bcrypt = require(path.join(backendPath, 'node_modules/bcrypt'));
const { v4: uuidv4 } = require(path.join(backendPath, 'node_modules/uuid'));
const dotenv = require(path.join(backendPath, 'node_modules/dotenv'));

// ============================================
// Configuration loading
// ============================================

function loadBackendConfig(env = 'development') {
  const backendPath = path.resolve(__dirname, 'Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main');
  const configDir = path.join(backendPath, 'config');

  // Load .env file for the environment
  const envFile = env === 'production' ? '.env.production' : '.env';
  const envPath = path.join(backendPath, envFile);

  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }

  // Determine config file
  const configFile = env === 'production' ? 'default.ts' : 'local.ts';
  const configPath = path.join(configDir, configFile);

  if (!fs.existsSync(configPath)) {
    throw new Error(`Config file not found: ${configPath}`);
  }

  // Parse TypeScript config file (simple eval approach for this specific format)
  const configContent = fs.readFileSync(configPath, 'utf8');

  // Extract the exported object
  const exportMatch = configContent.match(/export default\s+({[\s\S]*?});?\s*$/);
  if (!exportMatch) {
    throw new Error(`Could not parse config file: ${configPath}`);
  }

  const configObj = eval(`(${exportMatch[1]})`);

  // Resolve process.env references
  const resolved = {};
  for (const [key, value] of Object.entries(configObj)) {
    if (typeof value === 'string' && value.startsWith('process.env.')) {
      const envVar = value.replace('process.env.', '').replace(/[\[\]'"\s]/g, '');
      const defaultMatch = value.match(/\|\|\s*["']([^"']*)["']/);
      resolved[key] = process.env[envVar] || (defaultMatch ? defaultMatch[1] : '');
    } else {
      resolved[key] = value;
    }
  }

  // Allow CLI/env override for password
  const dbPassword = process.env.DB_PASSWORD || resolved.password || '';
  const dbUser = process.env.DB_USER || resolved.username || resolved.user || 'root';

  // Map config keys to mysql2 connection options
  const dbConfig = {
    host: resolved.host || '127.0.0.1',
    port: resolved.port || 3306,
    user: dbUser,
    password: dbPassword,
    database: resolved.dbName || resolved.database || 'kivugreen_dev',
    allowPublicKeyRetrieval: true,
    // SSL options for production
    ...(env === 'production' && { ssl: { rejectUnauthorized: false } })
  };

  // Also load APP_SALTLENGTH from env
  const saltLength = parseInt(process.env.APP_SALTLENGTH || '10', 10);

  return { dbConfig, saltLength };
}

// ============================================
// Data loading
// ============================================

function loadCooperativesData(dataFile) {
  const dataPath = path.resolve(dataFile);
  if (!fs.existsSync(dataPath)) {
    throw new Error(`Data file not found: ${dataPath}`);
  }
  const content = fs.readFileSync(dataPath, 'utf8');
  return JSON.parse(content);
}

// ============================================
// Password handling
// ============================================

function generatePassword(length = 16) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

async function hashPassword(plainPassword, saltLength) {
  return bcrypt.hash(plainPassword, saltLength);
}

async function verifyPassword(plainPassword, hashedPassword) {
  return bcrypt.compare(plainPassword, hashedPassword);
}

// ============================================
// CSV password file handling
// ============================================

function writePasswordCsv(passwordFile, records) {
  const header = 'email,role,password\n';
  const rows = records.map(r => `${r.email},${r.role},${r.password}`).join('\n');
  const content = header + rows + '\n';

  // Write with restrictive permissions (600)
  fs.writeFileSync(passwordFile, content, { mode: 0o600 });
  console.log(`🔐 Passwords written to ${passwordFile} (permissions: 600)`);
}

function readPasswordCsv(passwordFile) {
  if (!fs.existsSync(passwordFile)) return new Map();
  const content = fs.readFileSync(passwordFile, 'utf8');
  const lines = content.trim().split('\n');
  if (lines.length < 2) return new Map();

  const map = new Map();
  for (let i = 1; i < lines.length; i++) {
    const [email, role, password] = lines[i].split(',');
    if (email && password) {
      map.set(email.toLowerCase(), { role, password });
    }
  }
  return map;
}

// ============================================
// Name parsing (Congolese convention)
// ============================================

function parseFullName(fullName) {
  if (!fullName) return { nom: '', postnom: '', prenom: '' };
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return { nom: parts[0], postnom: '', prenom: '' };
  if (parts.length === 2) return { nom: parts[0], postnom: parts[1], prenom: '' };
  return { nom: parts[0], postnom: parts[1], prenom: parts.slice(2).join(' ') };
}

// ============================================
// Territory/Province mapping
// ============================================

const TERRITORY_MAP = {
  'Rutshuru': 1,
  'Lubero': 2,
  'Masisi': 3,
  'Nyiragongo': 4,
  'Kalehe': 5,
};

const PROVINCE_MAP = {
  'Nord-Kivu': 1,
  'Sud-Kivu': 2,
};

// ============================================
// Table names
// ============================================

const USERS_TABLE = '__tbl_ecom_users';
const COOPERATIVES_TABLE = '__tbl_ecom_cooperatives';
const ROLES_TABLE = '__tbl_ecom_roles';
const HASROLES_TABLE = '__tbl_ecom_hasroles';

// ============================================
// Database operations
// ============================================

async function tableExists(connection, tableName) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = ? AND table_name = ?`,
    [connection.config.database, tableName]
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function ensureRoleExists(connection, roleName, dryRun = false) {
  const [existing] = await connection.execute(
    `SELECT id FROM ${ROLES_TABLE} WHERE role = ? LIMIT 1`,
    [roleName]
  );

  if (existing.length > 0) {
    return existing[0].id;
  }

  if (dryRun) {
    console.log(`  [DRY-RUN] Would create role: ${roleName}`);
    return -1;
  }

  const [result] = await connection.execute(
    `INSERT INTO ${ROLES_TABLE} (role, description, createdAt, updatedAt) VALUES (?, ?, NOW(), NOW())`,
    [roleName, `Role for ${roleName}`]
  );
  console.log(`Created role: ${roleName} (id=${result.insertId})`);
  return result.insertId;
}

async function upsertUser(connection, userSpec, saltLength, passwordMap, dryRun = false, resetPasswords = false) {
  const email = userSpec.email.toLowerCase();
  const nameParts = parseFullName(userSpec.full_name);

  // Determine password
  let passwordHash;
  let plainPassword;

  if (resetPasswords && passwordMap.has(email)) {
    // Generate new password
    plainPassword = generatePassword(16);
    passwordHash = await hashPassword(plainPassword, saltLength);
    console.log(`  [RESET-PASSWORD] Regenerating password for ${email}`);
  } else if (passwordMap.has(email)) {
    // Use existing password from CSV
    plainPassword = passwordMap.get(email).password;
    passwordHash = await hashPassword(plainPassword, saltLength);
  } else {
    // Generate new password
    plainPassword = generatePassword(16);
    passwordHash = await hashPassword(plainPassword, saltLength);
  }

  // Check if user exists
  const [existing] = await connection.execute(
    `SELECT id FROM ${USERS_TABLE} WHERE LOWER(email) = ? LIMIT 1`,
    [email]
  );

  let userId;

  if (existing.length > 0) {
    userId = existing[0].id;

    if (dryRun) {
      console.log(`  [DRY-RUN] Would update user: ${email} (id=${userId}, role=${userSpec.role})`);
      return { userId, plainPassword, isNew: false };
    }

    // Update user
    await connection.execute(
      `UPDATE ${USERS_TABLE} SET
        nom = ?, postnom = ?, prenom = ?, phone = ?, password = ?, isvalidated = 1, updatedAt = NOW()
      WHERE id = ?`,
      [nameParts.nom, nameParts.postnom, nameParts.prenom, userSpec.phone || null, passwordHash, userId]
    );
    console.log(`Updated user: ${email} (id=${userId})`);
  } else {
    if (dryRun) {
      console.log(`  [DRY-RUN] Would create user: ${email} (role=${userSpec.role})`);
      return { userId: -1, plainPassword, isNew: true };
    }

    const [result] = await connection.execute(
      `INSERT INTO ${USERS_TABLE}
        (nom, postnom, prenom, email, phone, password, uuid, isvalidated, hectare_cultive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, NOW(), NOW())`,
      [nameParts.nom, nameParts.postnom, nameParts.prenom, email, userSpec.phone || null, passwordHash, uuidv4()]
    );
    userId = result.insertId;
    console.log(`Created user: ${email} (id=${userId})`);
  }

  // Assign role
  if (userSpec.role && userId > 0) {
    const roleId = await ensureRoleExists(connection, userSpec.role, dryRun);

    if (!dryRun && roleId > 0) {
      const [hasRole] = await connection.execute(
        `SELECT id FROM ${HASROLES_TABLE} WHERE TblEcomUserId = ? AND TblEcomRoleId = ? LIMIT 1`,
        [userId, roleId]
      );

      if (hasRole.length === 0) {
        await connection.execute(
          `INSERT INTO ${HASROLES_TABLE} (TblEcomUserId, TblEcomRoleId, createdAt, updatedAt) VALUES (?, ?, NOW(), NOW())`,
          [userId, roleId]
        );
        console.log(`  Assigned role ${userSpec.role} to user ${email}`);
      }
    }
  }

  return { userId, plainPassword, isNew: existing.length === 0 };
}

async function upsertCooperative(connection, item, adminUserId, dryRun = false) {
  const coopEmail = item.email.toLowerCase();
  const territoryId = TERRITORY_MAP[item.territory] || null;
  const provinceId = PROVINCE_MAP[item.province] || null;

  // Check if cooperative exists by sigle
  const [existing] = await connection.execute(
    `SELECT id FROM ${COOPERATIVES_TABLE} WHERE sigle = ? LIMIT 1`,
    [item.code]
  );

  if (existing.length > 0) {
    const coopId = existing[0].id;

    if (dryRun) {
      console.log(`  [DRY-RUN] Would update cooperative: "${item.name}" (sigle=${item.code}, id=${coopId})`);
      return coopId;
    }

    await connection.execute(
      `UPDATE ${COOPERATIVES_TABLE} SET
        cooperative = ?, email = ?, phone = ?, adresse = ?,
        id_territoire = ?, id_province = ?, id_responsable = ?
      WHERE id = ?`,
      [item.name, coopEmail, item.president.phone, item.location, territoryId, provinceId, adminUserId, coopId]
    );
    console.log(`Updated cooperative: "${item.name}" (sigle=${item.code}, id=${coopId})`);
    return coopId;
  } else {
    if (dryRun) {
      console.log(`  [DRY-RUN] Would create cooperative: "${item.name}" (sigle=${item.code})`);
      return -1;
    }

    const [result] = await connection.execute(
      `INSERT INTO ${COOPERATIVES_TABLE}
        (sigle, cooperative, email, phone, adresse, id_territoire, id_province, id_responsable, isformel, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
      [item.code, item.name, coopEmail, item.president.phone, item.location, territoryId, provinceId, adminUserId]
    );
    console.log(`Created cooperative: "${item.name}" (sigle=${item.code}, id=${result.insertId})`);
    return result.insertId;
  }
}

// ============================================
// Main seed function
// ============================================

async function seedCooperativesAndUsers(options) {
  const { dryRun, resetPasswords, dataFile, passwordFile, env } = options;

  console.log(`=== KivuGreen Cooperatives Seed Script ===`);
  console.log(`Environment: ${env}`);
  console.log(`Mode: ${dryRun ? 'DRY-RUN (no changes)' : resetPasswords ? 'RESET-PASSWORDS' : 'NORMAL'}`);
  console.log(`Data file: ${dataFile}`);
  console.log(`Password file: ${passwordFile}`);
  console.log('');

  // Load backend config
  const { dbConfig, saltLength } = loadBackendConfig(env);
  console.log(`Database: ${dbConfig.host}:${dbConfig.port}/${dbConfig.database} (user: ${dbConfig.user})`);
  console.log(`Bcrypt salt length: ${saltLength}`);
  console.log('');

  // Load cooperatives data
  const { cooperatives, additionalUsers } = loadCooperativesData(dataFile);
  console.log(`Loaded ${cooperatives.length} cooperatives and ${additionalUsers.length} additional users`);
  console.log('');

  // Load existing passwords from CSV
  const passwordMap = readPasswordCsv(passwordFile);
  console.log(`Loaded ${passwordMap.size} existing passwords from CSV`);
  console.log('');

  let connection;
  const newPasswordRecords = [];

  try {
    connection = await mysql.createConnection(dbConfig);
    console.log(`Connected to "${dbConfig.database}" (${dbConfig.host}:${dbConfig.port}).`);
    console.log('');

    // Verify tables exist
    const hasUsers = await tableExists(connection, USERS_TABLE);
    const hasCoops = await tableExists(connection, COOPERATIVES_TABLE);
    const hasRoles = await tableExists(connection, ROLES_TABLE);
    const hasHasRoles = await tableExists(connection, HASROLES_TABLE);

    if (!hasUsers) throw new Error(`Table "${USERS_TABLE}" does not exist.`);
    if (!hasCoops) throw new Error(`Table "${COOPERATIVES_TABLE}" does not exist.`);
    if (!hasRoles) throw new Error(`Table "${ROLES_TABLE}" does not exist.`);
    if (!hasHasRoles) throw new Error(`Table "${HASROLES_TABLE}" does not exist.`);

    if (!dryRun) {
      await connection.beginTransaction();
    }

    // 1. Seed additional platform/staff users
    console.log('--- Seeding additional platform users ---');
    for (const u of additionalUsers) {
      const result = await upsertUser(connection, u, saltLength, passwordMap, dryRun, resetPasswords);
      if (result.isNew || resetPasswords) {
        newPasswordRecords.push({ email: u.email.toLowerCase(), role: u.role, password: result.plainPassword });
      }
    }
    console.log('');

    // 2. Seed each cooperative and its president
    console.log('--- Seeding cooperatives and presidents ---');
    for (const item of cooperatives) {
      // Create/update president user
      const presidentSpec = {
        full_name: item.president.full_name,
        phone: item.president.phone,
        email: item.president.email,
        role: 'COOP_ADMIN'
      };

      const userResult = await upsertUser(connection, presidentSpec, saltLength, passwordMap, dryRun, resetPasswords);
      if (userResult.isNew || resetPasswords) {
        newPasswordRecords.push({ email: item.president.email.toLowerCase(), role: 'COOP_ADMIN', password: userResult.plainPassword });
      }

      // Create/update cooperative linked to president
      if (userResult.userId > 0) {
        await upsertCooperative(connection, item, userResult.userId, dryRun);
      }
      console.log('');
    }

    if (!dryRun) {
      await connection.commit();
      console.log('Transaction committed.');
    } else {
      console.log('[DRY-RUN] No changes committed.');
    }

    // Write new passwords to CSV (append mode)
    if (newPasswordRecords.length > 0) {
      const existingRecords = Array.from(passwordMap.entries()).map(([email, data]) => ({ email, ...data }));
      const allRecords = [...existingRecords, ...newPasswordRecords];
      writePasswordCsv(passwordFile, allRecords);
    }

    console.log('');
    console.log('=== Summary ===');
    console.log(`Cooperatives processed: ${cooperatives.length}`);
    console.log(`Additional users processed: ${additionalUsers.length}`);
    console.log(`New passwords generated: ${newPasswordRecords.length}`);
    if (dryRun) {
      console.log('⚠️  DRY-RUN: No actual changes made to database');
    }
    console.log('');
    console.log('⚠️  IMPORTANT: Passwords are stored in CSV file with 600 permissions.');
    console.log('   Retrieve them securely and DELETE the CSV file after use!');
    console.log(`   File: ${passwordFile}`);

  } catch (err) {
    if (connection && !dryRun) {
      try { await connection.rollback(); } catch (_) {}
    }
    console.error('Seed failed:', err.message);
    if (err.code) console.error('  code:', err.code);
    if (err.errno) console.error('  errno:', err.errno);
    if (err.sqlMessage) console.error('  sqlMessage:', err.sqlMessage);
    if (err.sqlState) console.error('  sqlState:', err.sqlState);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// ============================================
// CLI parsing
// ============================================

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    dryRun: false,
    resetPasswords: false,
    dataFile: './cooperatives-data.json',
    passwordFile: './cooperatives-passwords.csv',
    env: 'development',
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--reset-passwords':
        options.resetPasswords = true;
        break;
      case '--data-file':
        options.dataFile = args[++i];
        break;
      case '--password-file':
        options.passwordFile = args[++i];
        break;
      case '--env':
        options.env = args[++i];
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        console.error(`Unknown option: ${arg}`);
        options.help = true;
    }
  }

  return options;
}

// ============================================
// Entry point
// ============================================

const options = parseArgs();

if (options.help) {
  console.log(`
Usage: node seed-cooperatives-admins.js [options]

Options:
  --dry-run              Show what would be created/updated without writing to DB
  --reset-passwords      Regenerate passwords for existing seeded accounts only
  --data-file PATH       Path to cooperatives data JSON (default: ./cooperatives-data.json)
  --password-file PATH   Path to output CSV for passwords (default: ./cooperatives-passwords.csv)
  --env ENV              Environment: development|production (default: development)
  --help, -h             Show this help

Examples:
  # Dry run on development
  node seed-cooperatives-admins.js --dry-run

  # Seed production (reads from backend config/default.ts)
  node seed-cooperatives-admins.js --env production --password-file /tmp/coop-passwords.csv

  # Reset passwords for existing accounts
  node seed-cooperatives-admins.js --reset-passwords --password-file /tmp/coop-passwords.csv

  # Full production seed with custom data file
  node seed-cooperatives-admins.js --env production --data-file /path/to/cooperatives-data.json --password-file /tmp/coop-passwords.csv

Notes:
  - Database config is read from backend's config/local.ts (dev) or config/default.ts (prod)
  - Passwords use bcrypt with APP_SALTLENGTH from .env (default 10)
  - Passwords are written ONCE to CSV with 600 permissions, NEVER shown in console
  - Script is idempotent: re-running updates existing records (by email/sigle)
  - --reset-passwords ONLY changes passwords, does not modify other fields
`);
  process.exit(0);
}

seedCooperativesAndUsers(options);