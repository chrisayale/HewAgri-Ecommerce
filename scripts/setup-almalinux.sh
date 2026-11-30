#!/bin/bash
# =====================================================================
# KivuGreen - AlmaLinux 10 Server Initialization Script
# Run as ROOT on fresh AlmaLinux 10 server (95.216.18.142)
# =====================================================================
# This script:
#   1. Creates 'kivugreen' user with wheel group + limited sudoers
#   2. Sets up SSH key authentication (you provide public key)
#   3. Installs Node.js 20+, PM2, Nginx, Certbot
#   4. Creates /var/www/kivugreen directory structure
#   5. Configures firewalld (SSH, HTTP, HTTPS)
#   6. Enables SELinux boolean for Nginx -> Node.js proxy
#   7. Prepares Nginx config directory (/etc/nginx/conf.d/)
#
# USAGE:
#   1. Copy this script to server: scp scripts/setup-almalinux.sh root@95.216.18.142:/root/
#   2. Run as root: bash /root/setup-almalinux.sh
#   3. When prompted, paste your PUBLIC SSH key (id_ed25519.pub or id_rsa.pub)
# =====================================================================

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() { echo -e "${GREEN}[$(date '+%H:%M:%S')] $1${NC}"; }
warn() { echo -e "${YELLOW}[$(date '+%H:%M:%S')] WARNING: $1${NC}"; }
error() { echo -e "${RED}[$(date '+%H:%M:%S')] ERROR: $1${NC}"; exit 1; }
info() { echo -e "${BLUE}[$(date '+%H:%M:%S')] INFO: $1${NC}"; }

# Check running as root
if [[ $EUID -ne 0 ]]; then
   error "This script must be run as root"
fi

log "====================================================================="
log "KivuGreen AlmaLinux 10 Server Setup"
log "====================================================================="

# =====================================================================
# 1. CREATE KIVUGREEN USER WITH LIMITED SUDO
# =====================================================================
log "Creating 'kivugreen' user..."
if id "kivugreen" &>/dev/null; then
    warn "User 'kivugreen' already exists"
else
    useradd -m -s /bin/bash kivugreen
    log "User 'kivugreen' created"
fi

# Add to wheel group
usermod -aG wheel kivugreen
log "Added kivugreen to wheel group"

# Create limited sudoers for deployment commands only
log "Configuring passwordless sudo for deployment commands..."
cat > /etc/sudoers.d/kivugreen-deploy << 'SUDO_EOF'
# KivuGreen deployment - limited passwordless sudo
# Only allow specific commands needed by GitHub Actions workflow
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/nginx -t
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/systemctl reload nginx
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart nginx
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/systemctl start nginx
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/systemctl stop nginx
kivugreen ALL=(ALL) NOPASSWD: /usr/local/bin/pm2 *
kivugreen ALL=(ALL) NOPASSWD: /usr/bin/pm2 *
SUDO_EOF

chmod 440 /etc/sudoers.d/kivugreen-deploy
log "Sudoers configured: /etc/sudoers.d/kivugreen-deploy"

# =====================================================================
# 2. SSH KEY SETUP FOR KIVUGREEN USER
# =====================================================================
log "Setting up SSH key authentication for kivugreen..."
mkdir -p /home/kivugreen/.ssh
chmod 700 /home/kivugreen/.ssh

# Prompt for public key
echo ""
info "Paste your PUBLIC SSH key (content of ~/.ssh/id_ed25519.pub or ~/.ssh/id_rsa.pub):"
info "Press Enter after pasting, then Ctrl+D to finish:"
echo ""

PUBLIC_KEY=$(cat)

if [[ -z "$PUBLIC_KEY" ]]; then
    warn "No public key provided. You'll need to add it manually later:"
    warn "  echo 'YOUR_PUBLIC_KEY' >> /home/kivugreen/.ssh/authorized_keys"
else
    echo "$PUBLIC_KEY" > /home/kivugreen/.ssh/authorized_keys
    log "Public key installed"
fi

chmod 600 /home/kivugreen/.ssh/authorized_keys
chown -R kivugreen:kivugreen /home/kivugreen/.ssh
log "SSH directory permissions set"

# =====================================================================
# 3. INSTALL NODE.JS 20+, PM2, NGINX, CERTBOT
# =====================================================================
log "Installing system packages..."

# Update system
dnf update -y

# Install EPEL repository
dnf install -y epel-release

# Install Node.js 22.x via NodeSource (recommended for AlmaLinux 10 / DNF5)
log "Installing Node.js 22.x from NodeSource..."
curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -

# Install packages (nodejs includes npm)
dnf install -y nodejs nginx certbot python3-certbot-nginx

# Verify installations
NODE_VERSION=$(node --version)
NPM_VERSION=$(npm --version)
NGINX_VERSION=$(nginx -v 2>&1 | cut -d' ' -f3)
log "Node.js: $NODE_VERSION"
log "npm: $NPM_VERSION"
log "Nginx: $NGINX_VERSION"

# Install PM2 globally
npm install -g pm2
PM2_VERSION=$(pm2 --version)
log "PM2: $PM2_VERSION"

# =====================================================================
# 4. CREATE DIRECTORY STRUCTURE
# =====================================================================
log "Creating directory structure..."

# Web directories
mkdir -p /var/www/kivugreen/{backend,frontend,pos,admin}
mkdir -p /var/www/kivugreen/logs/pm2
mkdir -p /var/log/nginx

# Set ownership
chown -R kivugreen:kivugreen /var/www/kivugreen
chown -R kivugreen:kivugreen /var/log/nginx

# Permissions
chmod 755 /var/www/kivugreen
chmod 755 /var/www/kivugreen/*
chmod 755 /var/log/nginx

log "Directory structure created at /var/www/kivugreen"

# =====================================================================
# 5. CONFIGURE FIREWALLD
# =====================================================================
log "Configuring firewalld..."

systemctl enable --now firewalld

firewall-cmd --permanent --add-service=ssh
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-service=https
firewall-cmd --permanent --add-port=22/tcp

firewall-cmd --reload

log "Firewall rules applied:"
firewall-cmd --list-all

# =====================================================================
# 6. CONFIGURE SELINUX FOR NGINX PROXY
# =====================================================================
log "Configuring SELinux for Nginx -> Node.js proxy..."

# Allow Nginx to connect to backend ports (3002, 3000, 4003, etc.)
setsebool -P httpd_can_network_connect 1

# Verify
SELINUX_STATUS=$(getsebool httpd_can_network_connect)
log "SELinux httpd_can_network_connect: $SELINUX_STATUS"

# =====================================================================
# 7. PREPARE NGINX CONFIG DIRECTORY (ALMALINUX 10 STYLE)
# =====================================================================
log "Preparing Nginx config directory..."

# AlmaLinux 10 uses /etc/nginx/conf.d/ - ensure it exists
mkdir -p /etc/nginx/conf.d

# Remove default config if exists
if [[ -f /etc/nginx/conf.d/default.conf ]]; then
    mv /etc/nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf.bak
    log "Backed up default nginx config"
fi

# Enable and start Nginx (will fail until SSL certs + configs exist)
systemctl enable nginx
log "Nginx enabled (will start after configs + SSL certs are in place)"

# =====================================================================
# 8. SUMMARY & NEXT STEPS
# =====================================================================
log "====================================================================="
log "SERVER SETUP COMPLETE"
log "====================================================================="
echo ""
info "Next steps:"
echo "  1. Copy Nginx configs from your repo:"
echo "     cp /path/to/repo/deploy/nginx/*.conf /etc/nginx/conf.d/"
echo ""
echo "  2. Generate SSL certificates (run as root):"
echo "     certbot certonly --standalone -d kivugreen.cd -d www.kivugreen.cd \\"
echo "       -d pos.kivugreen.cd -d admin.kivugreen.cd -d api.kivugreen.cd \\"
echo "       --email your-email@domain.com --agree-tos --non-interactive"
echo ""
echo "  3. Test Nginx config:"
echo "     nginx -t"
echo ""
echo "  4. Start Nginx:"
echo "     systemctl start nginx"
echo ""
echo "  5. Add GitHub Secrets (on GitHub Web UI):"
echo "     SSH_HOST=95.216.18.142"
echo "     SSH_PORT=22"
echo "     SSH_USER=kivugreen"
echo "     SSH_PRIVATE_KEY=<your-private-key>"
echo ""
echo "  6. Trigger deployment:"
echo "     https://github.com/chrisayale/HewAgri-Ecommerce/actions"
echo ""
log "====================================================================="