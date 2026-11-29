#!/bin/bash
# Manual deployment script for KivuGreen
# Usage: ./deploy-manual.sh [production|staging]
# Run from the server as kivugreen user

set -e

ENVIRONMENT=${1:-production}
REPO_URL="https://github.com/YOUR_ORG/kivugreen.git"
BRANCH="main"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log() {
    echo -e "${GREEN}[$(date '+%Y-%m-%d %H:%M:%S')] $1${NC}"
}

warn() {
    echo -e "${YELLOW}[$(date '+%Y-%m-%d %H:%M:%S')] WARNING: $1${NC}"
}

error() {
    echo -e "${RED}[$(date '+%Y-%m-%d %H:%M:%S')] ERROR: $1${NC}"
    exit 1
}

# Check if running as kivugreen user
if [ "$USER" != "kivugreen" ]; then
    warn "This script should be run as 'kivugreen' user. Current user: $USER"
fi

# Paths
BASE_PATH="/var/www/kivugreen"
BACKEND_PATH="$BASE_PATH/backend"
FRONTEND_PATH="$BASE_PATH/frontend"
POS_PATH="$BASE_PATH/pos"
ADMIN_PATH="$BASE_PATH/admin"
REPO_PATH="/tmp/kivugreen-deploy-$(date +%s)"

log "Starting manual deployment for $ENVIRONMENT environment"

# 1. Clone/Update repository
log "Cloning repository..."
rm -rf "$REPO_PATH"
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$REPO_PATH"
cd "$REPO_PATH"

# 2. Deploy Backend
log "=== Deploying Backend ==="
cd "$REPO_PATH/Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main"

# Backup current build
if [ -d "$BACKEND_PATH/dist" ]; then
    mv "$BACKEND_PATH/dist" "$BACKEND_PATH/dist.backup.$(date +%Y%m%d_%H%M%S)"
fi

# Install & Build
npm ci --production=false
npm run build

# Copy to server
mkdir -p "$BACKEND_PATH"
cp -r dist "$BACKEND_PATH/"
cp package*.json "$BACKEND_PATH/"
cp ecosystem.config.js "$BACKEND_PATH/"

# Copy production env
if [ -f ".env.production" ]; then
    cp .env.production "$BACKEND_PATH/.env"
elif [ -f ".env.$ENVIRONMENT" ]; then
    cp ".env.$ENVIRONMENT" "$BACKEND_PATH/.env"
else
    warn "No .env.production found, using existing .env"
fi

# Install production deps
cd "$BACKEND_PATH"
npm ci --production

# Reload PM2
if pm2 list | grep -q "kivugreen-api"; then
    pm2 reload ecosystem.config.js --env production
else
    pm2 start ecosystem.config.js --env production
fi
pm2 save

log "Backend deployed successfully"

# 3. Deploy E-commerce Frontend (Next.js)
log "=== Deploying E-commerce Frontend ==="
cd "$REPO_PATH/Hewagri-ecommerce-Frontend"

# Backup
if [ -d "$FRONTEND_PATH/.next" ]; then
    mv "$FRONTEND_PATH/.next" "$FRONTEND_PATH/.next.backup.$(date +%Y%m%d_%H%M%S)"
fi
if [ -d "$FRONTEND_PATH/public" ]; then
    mv "$FRONTEND_PATH/public" "$FRONTEND_PATH/public.backup.$(date +%Y%m%d_%H%M%S)"
fi

# Install & Build
npm ci
NEXT_PUBLIC_API_URL=https://api.kivugreen.cd/api \
NEXT_PUBLIC_BASE_URL=https://api.kivugreen.cd/api \
npm run build

# Copy to server
mkdir -p "$FRONTEND_PATH"
cp -r .next "$FRONTEND_PATH/"
cp -r public "$FRONTEND_PATH/"
cp package*.json "$FRONTEND_PATH/"
cp next.config.mjs "$FRONTEND_PATH/"

# Copy production env
if [ -f ".env.production" ]; then
    cp .env.production "$FRONTEND_PATH/.env.production"
fi

cd "$FRONTEND_PATH"
npm ci --production

log "E-commerce Frontend deployed successfully"

# 4. Deploy POS Mobile (Expo Web)
log "=== Deploying POS Mobile ==="
cd "$REPO_PATH/Hewagri-POS-mobile/ecom-kivugreen-pos-main"

# Backup
if [ -d "$POS_PATH" ]; then
    mv "$POS_PATH" "$POS_PATH.backup.$(date +%Y%m%d_%H%M%S)"
fi

# Install & Build
npm ci
EXPO_PUBLIC_API_ENDPOINT=https://api.kivugreen.cd/api \
npx expo export --platform web --output-dir dist-web

# Copy to server
mkdir -p "$POS_PATH"
cp -r dist-web/* "$POS_PATH/"

log "POS Mobile deployed successfully"

# 5. Deploy Admin Frontend (Next.js)
log "=== Deploying Admin Frontend ==="
cd "$REPO_PATH/Hewagreen-administration-Frontend"

# Backup
if [ -d "$ADMIN_PATH/.next" ]; then
    mv "$ADMIN_PATH/.next" "$ADMIN_PATH/.next.backup.$(date +%Y%m%d_%H%M%S)"
fi
if [ -d "$ADMIN_PATH/public" ]; then
    mv "$ADMIN_PATH/public" "$ADMIN_PATH/public.backup.$(date +%Y%m%d_%H%M%S)"
fi

# Install & Build
npm ci
NEXT_PUBLIC_BASE_URL=https://api.kivugreen.cd/api \
NEXT_PUBLIC_BASE_URL_TEST=https://api.kivugreen.cd/api \
npm run build

# Copy to server
mkdir -p "$ADMIN_PATH"
cp -r .next "$ADMIN_PATH/"
cp -r public "$ADMIN_PATH/"
cp package*.json "$ADMIN_PATH/"
cp next.config.mjs "$ADMIN_PATH/"

# Copy production env
if [ -f ".env.production" ]; then
    cp .env.production "$ADMIN_PATH/.env.production"
fi

cd "$ADMIN_PATH"
npm ci --production

log "Admin Frontend deployed successfully"

# 6. Reload Nginx
log "=== Reloading Nginx ==="
nginx -t && systemctl reload nginx

# 7. Health Checks
log "=== Running Health Checks ==="
sleep 3

check_url() {
    local name=$1
    local url=$2
    local pattern=$3

    if curl -sf "$url" | grep -q "$pattern"; then
        log "✅ $name: OK"
        return 0
    else
        warn "⚠️ $name: FAILED"
        return 1
    fi
}

check_url "Backend API" "https://api.kivugreen.cd/health" "OK\|status"
check_url "E-commerce" "https://kivugreen.cd" "HewAgri\|KivuGreen"
check_url "POS Mobile" "https://pos.kivugreen.cd" "HewAgri\|KivuGreen"
check_url "Admin" "https://admin.kivugreen.cd" "KivuGreen\|Admin"

# 8. Show PM2 Status
log "=== PM2 Status ==="
pm2 status

log "=== Deployment Complete ==="
log "Cleanup: rm -rf $REPO_PATH"