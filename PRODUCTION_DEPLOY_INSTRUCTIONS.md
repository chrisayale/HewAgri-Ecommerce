# Production Deployment Instructions

## Overview
This document describes how to deploy the seed script to the production server (127.0.0.1:3306) and run it to populate the MySQL database with 36 cooperatives, their COOP_ADMIN presidents, and 4 additional platform users.

---

## Files to Copy to Production Server

Copy these files from the repository to the production server:

```
seed-cooperatives-admins.js           # Main seed script
cooperatives-data.json                # 36 real cooperatives with presidents (Jan-Oct 2026)
Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main/  # Backend code (for bcrypt, config, etc.)
```

**Recommended location on server:** `/var/www/kivugreen/seed/` or any directory accessible by the `kivugreen` user.

---

## Production Server Requirements

- **User:** `kivugreen` (the deployment user that runs PM2)
- **MySQL:** Running on `127.0.0.1:3306`
- **Database:** `EcomProd` (as defined in `config/default.ts`)
- **DB User:** `user_ecomProd` (as defined in `config/default.ts`)
- **DB Password:** Set via `DB_PASSWORD` environment variable or in `.env.production`
- **Node.js:** v20+ with npm
- **Backend dependencies:** Already installed via `npm ci` in the deployment

---

## Step 1: Prepare Environment Variables

Create or verify `.env.production` in the backend directory (`/var/www/kivugreen/backend/.env.production`):

```bash
# Database (used by config/default.ts)
DB_PASSWORD=your_production_db_password_here
DB_USER=user_ecomProd

# App config (used by helper.passwords.ts)
APP_SALTLENGTH=10

# Other required production vars (see .env.production.example)
JWT_SECRET=...
APP_APAPPACCESKEY=...
API_SMS_TOKEN=...
API_ACCESS_KEY=...
API_KEY_ACCESS=...
CORS_ORIGIN=https://kivugreen.cd,https://admin.kivugreen.cd,https://pos.kivugreen.cd
```

---

## Step 2: Run Dry-Run First (Safe Preview)

**Command to run on production server:**

```bash
cd /var/www/kivugreen/seed
DB_PASSWORD=your_production_db_password_here \
DB_USER=user_ecomProd \
node seed-cooperatives-admins.js \
  --data-file ./cooperatives-data.json \
  --password-file ./cooperatives-passwords.csv \
  --env production \
  --dry-run
```

**Expected output:**
- Shows "Would create/update" for 36 cooperatives
- Shows "Would create/update" for 40 users (36 COOP_ADMIN presidents + 4 platform users)
- No actual database changes
- No password CSV written

---

## Step 3: Run Actual Seed (Production)

**Command to run on production server:**

```bash
cd /var/www/kivugreen/seed
DB_PASSWORD=your_production_db_password_here \
DB_USER=user_ecomProd \
node seed-cooperatives-admins.js \
  --data-file ./cooperatives-data.json \
  --password-file ./cooperatives-passwords.csv \
  --env production
```

**Expected output:**
- Creates/updates 36 cooperatives in `__tbl_ecom_cooperatives`
- Creates/updates 40 users in `__tbl_ecom_users` with bcrypt-hashed passwords
- Assigns `COOP_ADMIN` role to 36 presidents, plus platform roles to 4 additional users
- Links each cooperative to its president via `id_responsable` foreign key
- Writes `cooperatives-passwords.csv` with **600 permissions** (readable only by owner)

---

## Step 4: Retrieve Passwords CSV

The CSV file `cooperatives-passwords.csv` contains:
```
email,role,password
coop.example1@kivugreen.cd,COOP_ADMIN,generated_password_1
president1@kivugreen.cd,COOP_ADMIN,generated_password_2
...
admin@kivugreen.cd,SUPER_ADMIN,generated_password_37
cto@kivugreen.cd,TECH_ADMIN,generated_password_38
```

**To retrieve:**
```bash
# Copy to local machine (replace with your server details)
scp kivugreen@your-server:/var/www/kivugreen/seed/cooperatives-passwords.csv ./cooperatives-passwords.csv

# Or cat it directly (only do this in a secure terminal)
cat /var/www/kivugreen/seed/cooperatives-passwords.csv
```

**IMPORTANT:** Store this CSV securely (password manager, encrypted drive). It contains the ONLY copy of the generated passwords.

---

## Step 5: Distribute Credentials to Cooperative Presidents

For each cooperative president:
1. Send their `@kivugreen.cd` email and password via secure channel (encrypted email, Signal, in-person)
2. Instruct them to login at `https://kivugreen.cd` or `https://pos.kivugreen.cd`
3. Recommend they change password on first login (if password change feature exists)

---

## Step 6: Securely Delete Passwords CSV from Server

**After all credentials have been distributed:**

```bash
# Securely overwrite and delete
shred -vfz -n 3 /var/www/kivugreen/seed/cooperatives-passwords.csv
rm /var/www/kivugreen/seed/cooperatives-passwords.csv
```

Or simply:
```bash
rm /var/www/kivugreen/seed/cooperatives-passwords.csv
```

---

## Step 7: Verify Seed Success

```bash
# Check cooperatives count
mysql -u user_ecomProd -p -h 127.0.0.1 -P 3306 EcomProd -e "SELECT COUNT(*) FROM __tbl_ecom_cooperatives;"

# Check users count with COOP_ADMIN role
mysql -u user_ecomProd -p -h 127.0.0.1 -P 3306 EcomProd -e "
  SELECT u.email, u.nom, u.postnom, u.prenom, r.role
  FROM __tbl_ecom_users u
  JOIN __tbl_ecom_hasroles hr ON u.id = hr.TblEcomUserId
  JOIN __tbl_ecom_roles r ON hr.TblEcomRoleId = r.id
  WHERE r.role = 'COOP_ADMIN';
"

# Check cooperative-president links
mysql -u user_ecomProd -p -h 127.0.0.1 -P 3306 EcomProd -e "
  SELECT c.sigle, c.cooperative, u.email as president_email
  FROM __tbl_ecom_cooperatives c
  JOIN __tbl_ecom_users u ON c.id_responsable = u.id;
"
```

---

## Seed Script Options Reference

| Option | Description |
|--------|-------------|
| `--dry-run` | Preview changes without writing to DB |
| `--reset-passwords` | Regenerate passwords for existing seeded accounts only |
| `--data-file PATH` | Path to cooperatives JSON (default: `./cooperatives-data.json`) |
| `--password-file PATH` | Path to output CSV (default: `./cooperatives-passwords.csv`) |
| `--env ENV` | Environment: `development` or `production` (default: `development`) |
| `--help` | Show help |

---

## Idempotency Guarantees

The script is **fully idempotent** - safe to run multiple times:
- **Users:** Upserted by `email` (unique)
- **Cooperatives:** Upserted by `sigle` (unique)
- **Roles:** Created if missing, then linked via `hasroles`
- **Passwords:** 
  - First run: Generated randomly, saved to CSV
  - Subsequent runs: Reads from CSV, reuses same passwords
  - With `--reset-passwords`: Regenerates for existing accounts, updates CSV

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `ER_ACCESS_DENIED_ERROR` | Verify `DB_PASSWORD` and `DB_USER` in env |
| `ECONNREFUSED` | Verify MySQL is running on 127.0.0.1:3306 |
| `bcrypt` errors | Ensure backend `node_modules` exists (run `npm ci` in backend) |
| `config/default.ts` not found | Ensure backend code is deployed |
| Permission denied on CSV | Run as `kivugreen` user (same as PM2) |

---

## Git Changes Summary

This deployment includes the following commits:

1. **f388d70** - feat: add idempotent seed script for 36 cooperatives and their COOP_ADMIN presidents
2. **Current** - chore: update deploy.yml to exclude seed scripts from production deployment
   - Added `--exclude=seed-*.js --exclude=fix-*.js --exclude=add-*.js` to backend tar command
   - Cookies files already in .gitignore (not tracked)

---

## Security Notes

- ✅ Passwords use bcrypt (cost 10) matching backend's `helper.passwords.ts`
- ✅ Passwords written to CSV with 600 permissions (owner read/write only)
- ✅ Passwords NEVER logged to console
- ✅ Script reads DB config from backend's config files (not hardcoded)
- ✅ Uses `allowPublicKeyRetrieval: true` for MySQL 8.0 compatibility
- ✅ Idempotent - safe to re-run without duplicate data

---

## Rollback Plan

If seed causes issues:
```bash
# Delete seeded cooperatives (by known sigle pattern)
mysql -u user_ecomProd -p -h 127.0.0.1 -P 3306 EcomProd -e "
  DELETE FROM __tbl_ecooperatives WHERE sigle LIKE 'COOP-%';
"

# Delete seeded users (by known email pattern)
mysql -u user_ecomProd -p -h 127.0.0.1 -P 3306 EcomProd -e "
  DELETE FROM __tbl_ecom_users WHERE email LIKE '%@kivugreen.cd';
"
```

---

*Generated on 2026-12-02*