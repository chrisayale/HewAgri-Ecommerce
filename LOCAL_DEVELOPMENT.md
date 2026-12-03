# HEWAGRI E-Commerce - Guide de Développement Local

Ce document explique comment lancer tous les services HEWAGRI E-Commerce en environnement de développement local.

## Architecture des Services

| Service | Technologie | Port | URL |
|---------|-------------|------|-----|
| **Backend API** | Node.js/TypeScript/Express/Sequelize | 3002 | http://localhost:3002 |
| **Frontend E-Commerce** | Next.js 14 (App Router) | 3001 | http://localhost:3001 |
| **Frontend Administration** | Next.js 14 (Pages Router) | 4003 | http://localhost:4003 |
| **POS Mobile** | Expo/React Native | 8081 (web) | http://localhost:8081 |

## Prérequis

- **Node.js** >= 18.x (recommandé: 20.x LTS)
- **npm** >= 9.x
- **MySQL** 8.0+ (local ou via Docker)
- **Expo CLI** (installé automatiquement via `npx`)

### Optionnel - Docker pour MySQL

Si vous n'avez pas MySQL installé localement :

```bash
docker run -d \
  --name mysql-hewagri \
  -e MYSQL_ROOT_PASSWORD=rootpassword \
  -e MYSQL_DATABASE=kivugreen_dev \
  -e MYSQL_USER=kgreen_dev_user \
  -e MYSQL_PASSWORD="[.UR7o]wgx)7/5[c" \
  -p 3306:3306 \
  mysql:8.0
```

## Démarrage Rapide (Tout-en-un)

### Windows (PowerShell)

```powershell
# Depuis la racine du projet
.\start-all.ps1
```

### Linux/macOS/WSL (Bash)

```bash
# Rendre exécutable
chmod +x start-all.sh

# Lancer tout
./start-all.sh
```

## Démarrage Sélectif

### PowerShell
```powershell
# Backend seulement
.\start-all.ps1 -BackendOnly

# Frontend E-Commerce seulement
.\start-all.ps1 -FrontendOnly

# Frontend Administration seulement
.\start-all.ps1 -AdminOnly

# POS Mobile seulement
.\start-all.ps1 -PosOnly

# Sans installer les dépendances (si déjà faites)
.\start-all.ps1 -SkipInstall
```

### Bash
```bash
# Backend seulement
./start-all.sh --backend-only

# Frontend E-Commerce seulement
./start-all.sh --frontend-only

# Frontend Administration seulement
./start-all.sh --admin-only

# POS Mobile seulement
./start-all.sh --pos-only

# Sans installer les dépendances
./start-all.sh --skip-install
```

## Démarrage Manuel (Alternative)

Si vous préférez lancer chaque service dans un terminal séparé :

### Terminal 1 - Backend
```bash
cd Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main
npm install  # Première fois seulement
npm run dev
```

### Terminal 2 - Frontend E-Commerce
```bash
cd Hewagri-ecommerce-Frontend
npm install  # Première fois seulement
npm run dev
```

### Terminal 3 - Frontend Administration
```bash
cd Hewagreen-administration-Frontend
npm install  # Première fois seulement
npm run dev
```

### Terminal 4 - POS Mobile
```bash
cd Hewagri-POS-mobile/ecom-kivugreen-pos-main
npm install  # Première fois seulement
npx expo start --web
```

## Configuration de la Base de Données

Le backend utilise la configuration dans `config/local.ts` :

```typescript
{
  "port": 3306,
  "host": "localhost",
  "dbName": "kivugreen_dev",
  "username": "kgreen_dev_user",
  "password": process.env.DB_PASSWORD || "",
  "dialect": "mysql",
  "logging": false,
  "timeZone": "+02:00"
}
```

Le mot de passe est défini dans `.env` : `DB_PASSWORD="[.UR7o]wgx)7/5[c"`

### Synchronisation des Modèles (Première fois)

Pour créer les tables automatiquement au premier démarrage :

1. Modifier `.env` : `SYNC_MODELS=true`
2. Démarrer le backend
3. Une fois les tables créées, remettre `SYNC_MODELS=false`

Ou exécuter manuellement les migrations si disponibles.

## Variables d'Environnement Importantes

### Backend (`.env`)
```env
APP_PORT=3002
NODE_ENV=development
DB_PASSWORD="[.UR7o]wgx)7/5[c"
JWT_SECRET="hewagri-jwt-secret-local-dev-2024"
CORS_ORIGIN="http://localhost:3001,http://localhost:4003,http://localhost:8081"
SYNC_MODELS=false
```

### Frontend E-Commerce (`.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:3002
NEXT_PUBLIC_BASE_URL=http://localhost:3002
```

### Frontend Administration (`.env`)
```env
NEXT_PUBLIC_BASE_URL=https://ecomv2.kivugreen.cd
# Pour le dev local, créer un .env.local avec :
# NEXT_PUBLIC_BASE_URL=http://localhost:3002
```

### POS Mobile (`.env`)
```env
EXPO_PUBLIC_API_ENDPOINT=http://localhost:3002
```

## Résolution des Problèmes Courants

### Port déjà utilisé
```bash
# Trouver le processus
lsof -i :3002  # Linux/macOS
netstat -ano | findstr :3002  # Windows

# Tuer le processus
kill -9 <PID>  # Linux/macOS
taskkill /PID <PID> /F  # Windows
```

### Erreurs de modules Node.js
```bash
# Nettoyer et réinstaller
rm -rf node_modules package-lock.json
npm install
```

### Problèmes de base de données
1. Vérifier que MySQL tourne : `mysql -u kgreen_dev_user -p kivugreen_dev`
2. Vérifier les variables d'environnement dans `.env`
3. Vérifier les logs du backend pour les erreurs de connexion

### Expo ne démarre pas
```bash
# Nettoyer le cache Expo
npx expo start --clear

# Ou réinstaller
rm -rf node_modules
npm install
npx expo install --fix
```

## Arrêt des Services

- **Scripts automatisés** : `Ctrl+C` dans le terminal où le script tourne
- **Manuels** : `Ctrl+C` dans chaque terminal

## Commandes Utiles

### Backend
```bash
npm run dev        # Développement avec hot-reload
npm run build      # Compiler TypeScript
npm run start      # Production (après build)
```

### Frontend E-Commerce
```bash
npm run dev        # Développement (port 3001 par défaut)
npm run build      # Build production
npm run start      # Production (port 3000)
npm run lint       # Linter
```

### Frontend Administration
```bash
npm run dev        # Développement (port 4003)
npm run build      # Build production
npm run start      # Production (port 4003)
npm run lint       # Linter
```

### POS Mobile
```bash
npx expo start           # Démarrer Expo (interface interactive)
npx expo start --web     # Version web seulement
npx expo start --android # Sur device/emulateur Android
npx expo start --ios     # Sur simulateur iOS (macOS seulement)
npx expo lint            # Linter
```

## Tests

### Backend
```bash
cd Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main
npm test  # Si configuré
```

### Frontends
```bash
# E-Commerce
cd Hewagri-ecommerce-Frontend
npm test  # Si configuré

# Administration
cd Hewagreen-administration-Frontend
npm test  # Si configuré (Playwright configuré)
```

## Structure des Dossiers Principaux

```
HEWAGRI-ECOMMERCE/
├── Hewagri-ecommerce-Backend/
│   └── ecom-kivugreen-backend-ts-main/     # API Backend (Express + TypeScript + Sequelize)
├── Hewagri-ecommerce-Frontend/              # Frontend Client (Next.js 14)
├── Hewagreen-administration-Frontend/       # Back-office Admin (Next.js 14)
├── Hewagri-POS-mobile/
│   └── ecom-kivugreen-pos-main/             # Application POS (Expo + React Native)
├── start-all.ps1                            # Script de lancement Windows
├── start-all.sh                             # Script de lancement Linux/macOS/WSL
└── LOCAL_DEVELOPMENT.md                     # Ce fichier
```

## Comptes de Test (après seed)

Après avoir lancé le backend avec `SYNC_MODELS=true` ou après avoir exécuté les seeds :

| Rôle | Email | Mot de passe |
|------|-------|--------------|
| SUPER_ADMIN | admin@kivugreen.cd | (défini dans seed) |
| COOP_ADMIN | president@coop.example | (défini dans seed) |

Voir `test-coop-passwords.csv` pour les mots de passe des coopératives.

## Support

Pour toute question ou problème :
1. Vérifier les logs dans chaque terminal
2. Consulter ce guide pour les problèmes courants
3. Vérifier les issues GitHub du projet

---

**Dernière mise à jour** : Décembre 2024
**Version du projet** : 1.8.0 (Backend)