#!/bin/bash
# HEWAGRI E-Commerce - Lancement de tous les services en local
# Usage: ./start-all.sh [--skip-install] [--backend-only] [--frontend-only] [--admin-only] [--pos-only]

set -e

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
WHITE='\033[1;37m'
NC='\033[0m' # No Color

SKIP_INSTALL=false
BACKEND_ONLY=false
FRONTEND_ONLY=false
ADMIN_ONLY=false
POS_ONLY=false

# Parser les arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --skip-install)
            SKIP_INSTALL=true
            shift
            ;;
        --backend-only)
            BACKEND_ONLY=true
            shift
            ;;
        --frontend-only)
            FRONTEND_ONLY=true
            shift
            ;;
        --admin-only)
            ADMIN_ONLY=true
            shift
            ;;
        --pos-only)
            POS_ONLY=true
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [options]"
            echo "Options:"
            echo "  --skip-install    Ne pas installer les dépendances"
            echo "  --backend-only    Lancer seulement le backend"
            echo "  --frontend-only   Lancer seulement le frontend e-commerce"
            echo "  --admin-only      Lancer seulement le frontend administration"
            echo "  --pos-only        Lancer seulement le POS mobile"
            echo "  -h, --help        Afficher cette aide"
            exit 0
            ;;
        *)
            echo "Option inconnue: $1"
            exit 1
            ;;
    esac
done

# Fonctions d'affichage
print_header() {
    echo -e "\n${CYAN}╔══════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${CYAN}║ $1${NC}"
    echo -e "${CYAN}╚══════════════════════════════════════════════════════════════╝${NC}\n"
}

print_success() { echo -e "${GREEN}✓ $1${NC}"; }
print_error() { echo -e "${RED}✗ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠ $1${NC}"; }
print_info() { echo -e "${CYAN}ℹ $1${NC}"; }
print_step() { echo -e "${BLUE}🚀 $1${NC}"; }

# Vérifier les prérequis
check_prerequisites() {
    print_header "VÉRIFICATION DES PRÉREQUIS"

    local errors=0

    if command -v node &> /dev/null; then
        print_success "Node.js: $(node --version)"
    else
        print_error "Node.js n'est pas installé"
        ((errors++))
    fi

    if command -v npm &> /dev/null; then
        print_success "npm: $(npm --version)"
    else
        print_error "npm n'est pas installé"
        ((errors++))
    fi

    if command -v mysql &> /dev/null; then
        print_success "MySQL: $(mysql --version | head -1)"
    else
        print_warning "MySQL non trouvé dans PATH (peut être dans Docker)"
    fi

    if command -v npx &> /dev/null; then
        print_success "npx disponible"
    else
        print_warning "npx non disponible"
    fi

    if [[ $errors -gt 0 ]]; then
        exit 1
    fi
}

# Installer les dépendances
install_deps() {
    local path=$1
    local name=$2

    print_step "Installation des dépendances pour $name..."
    cd "$path"
    npm install > /dev/null 2>&1
    print_success "Dépendances installées pour $name"
    cd - > /dev/null
}

# Variables pour stocker les PIDs
BACKEND_PID=""
FRONTEND_PID=""
ADMIN_PID=""
POS_PID=""

# Nettoyage à la sortie
cleanup() {
    print_header "ARRÊT DE TOUS LES SERVICES"

    for pid in "$BACKEND_PID" "$FRONTEND_PID" "$ADMIN_PID" "$POS_PID"; do
        if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
            print_info "Arrêt du processus $pid..."
            kill "$pid" 2>/dev/null || true
        fi
    done

    # Tuer les processus sur nos ports
    for port in 3001 3002 4003 8081; do
        pid=$(lsof -ti:$port 2>/dev/null | head -1)
        if [[ -n "$pid" ]]; then
            print_info "Arrêt du processus sur le port $port (PID: $pid)..."
            kill "$pid" 2>/dev/null || true
        fi
    done

    print_success "Tous les services ont été arrêtés"
    exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# Démarrer le backend
start_backend() {
    print_header "DÉMARRAGE DU BACKEND (Port 3002)"

    local backend_path="Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main"

    if [[ "$SKIP_INSTALL" != "true" ]] && [[ ! -d "$backend_path/node_modules" ]]; then
        install_deps "$backend_path" "Backend"
    fi

    print_step "Démarrage du backend sur http://localhost:3002"
    cd "$backend_path"
    npm run dev &
    BACKEND_PID=$!
    cd - > /dev/null

    print_success "Backend démarré (PID: $BACKEND_PID)"
    sleep 3
}

# Démarrer le frontend e-commerce
start_frontend_ecommerce() {
    print_header "DÉMARRAGE FRONTEND E-COMMERCE (Port 3001)"

    local frontend_path="Hewagri-ecommerce-Frontend"

    if [[ "$SKIP_INSTALL" != "true" ]] && [[ ! -d "$frontend_path/node_modules" ]]; then
        install_deps "$frontend_path" "Frontend E-Commerce"
    fi

    print_step "Démarrage du frontend e-commerce sur http://localhost:3001"
    cd "$frontend_path"
    npm run dev &
    FRONTEND_PID=$!
    cd - > /dev/null

    print_success "Frontend E-Commerce démarré (PID: $FRONTEND_PID)"
}

# Démarrer le frontend administration
start_frontend_admin() {
    print_header "DÉMARRAGE FRONTEND ADMINISTRATION (Port 4003)"

    local admin_path="Hewagreen-administration-Frontend"

    if [[ "$SKIP_INSTALL" != "true" ]] && [[ ! -d "$admin_path/node_modules" ]]; then
        install_deps "$admin_path" "Frontend Administration"
    fi

    print_step "Démarrage du frontend administration sur http://localhost:4003"
    cd "$admin_path"
    npm run dev &
    ADMIN_PID=$!
    cd - > /dev/null

    print_success "Frontend Administration démarré (PID: $ADMIN_PID)"
}

# Démarrer le POS Mobile
start_pos_mobile() {
    print_header "DÉMARRAGE POS MOBILE (Expo - Port 8081)"

    local pos_path="Hewagri-POS-mobile/ecom-kivugreen-pos-main"

    if [[ "$SKIP_INSTALL" != "true" ]] && [[ ! -d "$pos_path/node_modules" ]]; then
        install_deps "$pos_path" "POS Mobile"
    fi

    print_step "Démarrage de l'application POS Mobile (Expo)"
    print_info "Interface Web: http://localhost:8081"
    print_info "Scannez le QR code avec l'app Expo Go sur mobile"

    cd "$pos_path"
    npx expo start --web &
    POS_PID=$!
    cd - > /dev/null

    print_success "POS Mobile démarré (PID: $POS_PID)"
}

# Point d'entrée principal
print_header "HEWAGRI E-COMMERCE - LANCEMENT LOCAL"

check_prerequisites

# Déterminer quels services lancer
if [[ "$BACKEND_ONLY" == "true" ]]; then
    start_backend
elif [[ "$FRONTEND_ONLY" == "true" ]]; then
    start_frontend_ecommerce
elif [[ "$ADMIN_ONLY" == "true" ]]; then
    start_frontend_admin
elif [[ "$POS_ONLY" == "true" ]]; then
    start_pos_mobile
else
    # Lancer tout par défaut
    start_backend
    start_frontend_ecommerce
    start_frontend_admin
    start_pos_mobile
fi

print_header "SERVICES EN COURS D'EXÉCUTION"
print_warning "Appuyez sur Ctrl+C pour arrêter tous les services"
echo ""
print_info "📋 RÉCAPITULATIF DES URLs:"
echo -e "   ${WHITE}Backend API:         http://localhost:3002${NC}"
echo -e "   ${WHITE}Frontend E-Commerce: http://localhost:3001${NC}"
echo -e "   ${WHITE}Frontend Admin:      http://localhost:4003${NC}"
echo -e "   ${WHITE}POS Mobile (Web):    http://localhost:8081${NC}"
echo ""

# Attendre indéfiniment
wait
