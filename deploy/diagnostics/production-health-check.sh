#!/usr/bin/env bash
# ============================================================================
# HewAgri-Ecommerce - Production Health Check Script
# ============================================================================
# Description: Diagnostic complet de l'environnement de production en lecture seule
# Usage: ./production-health-check.sh [--json]
# Auteur: HewAgri-Ecommerce Team
# Version: 1.0.0
# ============================================================================

set -euo pipefail

# ----------------------------------------------------------------------------
# Configuration
# ----------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# Chemins de production
BACKEND_PATH="/var/www/kivugreen/backend"
FRONTEND_PATH="/var/www/kivugreen/frontend"
POS_PATH="/var/www/kivugreen/pos"
ADMIN_PATH="/var/www/kivugreen/admin"

# Domaines à tester
DOMAINS=(
    "api.kivugreen.cd"
    "kivugreen.cd"
    "pos.kivugreen.cd"
    "admin.kivugreen.cd"
)

# Endpoints API à tester
API_ENDPOINTS=(
    "/health"
    "/api/status"
    "/api/products"
    "/api/categories"
)

# Timeouts
CURL_TIMEOUT=10
CURL_CONNECT_TIMEOUT=5

# ----------------------------------------------------------------------------
# Variables globales
# ----------------------------------------------------------------------------
JSON_OUTPUT=false
RESULTS=()
OVERALL_STATUS="SUCCESS"

# ----------------------------------------------------------------------------
# Couleurs pour sortie terminal
# ----------------------------------------------------------------------------
if [[ -t 1 ]] && [[ "${TERM:-}" != "dumb" ]]; then
    RED='\033[0;31m'
    GREEN='\033[0;32m'
    YELLOW='\033[1;33m'
    BLUE='\033[0;34m'
    BOLD='\033[1m'
    NC='\033[0m' # No Color
else
    RED=''
    GREEN=''
    YELLOW=''
    BLUE=''
    BOLD=''
    NC=''
fi

# ----------------------------------------------------------------------------
# Fonctions utilitaires
# ----------------------------------------------------------------------------

log_info() {
    echo -e "${BLUE}[INFO]${NC} $*"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $*"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $*"
}

log_error() {
    echo -e "${RED}[FAILED]${NC} $*"
}

log_section() {
    echo -e "\n${BOLD}=== $* ===${NC}"
}

# Ajouter un résultat au tableau
add_result() {
    local component="$1"
    local status="$2"       # SUCCESS, WARNING, FAILED
    local message="$3"
    local details="${4:-}"

    RESULTS+=("$(jq -n \
        --arg component "$component" \
        --arg status "$status" \
        --arg message "$message" \
        --arg details "$details" \
        '{component: $component, status: $status, message: $message, details: $details}')")

    # Mettre à jour le statut global
    if [[ "$status" == "FAILED" ]]; then
        OVERALL_STATUS="FAILED"
    elif [[ "$status" == "WARNING" && "$OVERALL_STATUS" == "SUCCESS" ]]; then
        OVERALL_STATUS="WARNING"
    fi
}

# Afficher un résultat en mode terminal
print_result() {
    local component="$1"
    local status="$2"
    local message="$3"
    local details="${4:-}"

    case "$status" in
        SUCCESS)
            log_success "$component: $message"
            ;;
        WARNING)
            log_warning "$component: $message"
            ;;
        FAILED)
            log_error "$component: $message"
            ;;
    esac

    if [[ -n "$details" ]]; then
        echo "  Details: $details"
    fi
}

# Vérifier si une commande existe
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Faire une requête HTTP avec gestion d'erreur
http_get() {
    local url="$1"
    local expected_codes="${2:-200}"
    local output_file="${3:-/dev/null}"

    if curl -sfL \
        --max-time "$CURL_TIMEOUT" \
        --connect-timeout "$CURL_CONNECT_TIMEOUT" \
        --header "Accept: application/json" \
        --header "User-Agent: HewAgri-HealthCheck/1.0" \
        -o "$output_file" \
        -w "%{http_code}" \
        "$url" 2>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Obtenir le code HTTP sans afficher le body
http_code() {
    local url="$1"
    curl -sL \
        --max-time "$CURL_TIMEOUT" \
        --connect-timeout "$CURL_CONNECT_TIMEOUT" \
        --header "Accept: application/json" \
        --header "User-Agent: HewAgri-HealthCheck/1.0" \
        -o /dev/null \
        -w "%{http_code}" \
        "$url" 2>/dev/null || echo "000"
}

# ----------------------------------------------------------------------------
# Vérifications
# ----------------------------------------------------------------------------

check_directories() {
    log_section "Vérification des répertoires de déploiement"

    local dirs=(
        "$BACKEND_PATH:Backend API"
        "$FRONTEND_PATH:Frontend E-commerce"
        "$POS_PATH:POS Mobile"
        "$ADMIN_PATH:Admin Frontend"
    )

    for entry in "${dirs[@]}"; do
        local path="${entry%%:*}"
        local name="${entry##*:}"

        if [[ -d "$path" ]]; then
            local file_count=$(find "$path" -type f 2>/dev/null | wc -l)
            add_result "$name" "SUCCESS" "Répertoire présent" "Chemin: $path, Fichiers: $file_count"
            print_result "$name" "SUCCESS" "Répertoire présent" "Chemin: $path, Fichiers: $file_count"
        else
            add_result "$name" "FAILED" "Répertoire manquant" "Chemin attendu: $path"
            print_result "$name" "FAILED" "Répertoire manquant" "Chemin attendu: $path"
        fi
    done
}

check_pm2() {
    log_section "Vérification des processus PM2"

    if ! command_exists pm2; then
        add_result "PM2" "FAILED" "PM2 non installé ou pas dans PATH"
        print_result "PM2" "FAILED" "PM2 non installé ou pas dans PATH"
        return
    fi

    # Récupérer la liste des processus en JSON
    local pm2_output
    if ! pm2_output=$(pm2 jlist 2>/dev/null); then
        add_result "PM2" "FAILED" "Impossible de récupérer la liste des processus PM2"
        print_result "PM2" "FAILED" "Impossible de récupérer la liste des processus PM2"
        return
    fi

    # Parser le JSON avec jq
    local process_count
    process_count=$(echo "$pm2_output" | jq 'length' 2>/dev/null || echo "0")

    if [[ "$process_count" -eq 0 ]]; then
        add_result "PM2" "WARNING" "Aucun processus PM2 en cours d'exécution"
        print_result "PM2" "WARNING" "Aucun processus PM2 en cours d'exécution"
        return
    fi

    local online_count=0
    local errored_count=0
    local stopped_count=0

    while IFS= read -r process; do
        local name=$(echo "$process" | jq -r '.name // "unknown"')
        local status=$(echo "$process" | jq -r '.pm2_env.status // "unknown"')
        local restarts=$(echo "$process" | jq -r '.pm2_env.restart_time // 0')
        local memory=$(echo "$process" | jq -r '.monit.memory // 0')
        local cpu=$(echo "$process" | jq -r '.monit.cpu // 0')

        case "$status" in
            "online")
                ((online_count++))
                add_result "PM2:$name" "SUCCESS" "Processus en ligne" "Redémarrages: $restarts, RAM: $((memory/1024/1024))MB, CPU: ${cpu}%"
                print_result "PM2:$name" "SUCCESS" "Processus en ligne" "Redémarrages: $restarts, RAM: $((memory/1024/1024))MB, CPU: ${cpu}%"
                ;;
            "errored")
                ((errored_count++))
                add_result "PM2:$name" "FAILED" "Processus en erreur" "Redémarrages: $restarts"
                print_result "PM2:$name" "FAILED" "Processus en erreur" "Redémarrages: $restarts"
                ;;
            "stopped")
                ((stopped_count++))
                add_result "PM2:$name" "WARNING" "Processus arrêté" "Redémarrages: $restarts"
                print_result "PM2:$name" "WARNING" "Processus arrêté" "Redémarrages: $restarts"
                ;;
            *)
                add_result "PM2:$name" "WARNING" "Statut inconnu: $status" "Redémarrages: $restarts"
                print_result "PM2:$name" "WARNING" "Statut inconnu: $status" "Redémarrages: $restarts"
                ;;
        esac
    done < <(echo "$pm2_output" | jq -c '.[]' 2>/dev/null)

    # Résumé global
    if [[ $errored_count -gt 0 ]]; then
        add_result "PM2:Summary" "FAILED" "$errored_count processus en erreur sur $process_count total"
    elif [[ $stopped_count -gt 0 ]]; then
        add_result "PM2:Summary" "WARNING" "$stopped_count processus arrêté(s), $online_count en ligne sur $process_count total"
    else
        add_result "PM2:Summary" "SUCCESS" "Tous les $process_count processus sont en ligne"
    fi
}

check_ports() {
    log_section "Vérification des ports d'écoute"

    # Ports attendus (configurables via variables d'env si besoin)
    local expected_ports=(
        "3000:Backend API"
        "3001:Frontend E-commerce (Next.js)"
        "3002:POS Mobile"
        "3003:Admin Frontend"
    )

    local listening_ports
    if command_exists ss; then
        listening_ports=$(ss -tlnp 2>/dev/null | grep LISTEN || true)
    elif command_exists netstat; then
        listening_ports=$(netstat -tlnp 2>/dev/null | grep LISTEN || true)
    else
        add_result "Ports" "WARNING" "Ni 'ss' ni 'netstat' disponible pour vérifier les ports"
        print_result "Ports" "WARNING" "Ni 'ss' ni 'netstat' disponible pour vérifier les ports"
        return
    fi

    for entry in "${expected_ports[@]}"; do
        local port="${entry%%:*}"
        local name="${entry##*:}"

        if echo "$listening_ports" | grep -q ":$port "; then
            local pid_info=$(echo "$listening_ports" | grep ":$port " | head -1 | awk '{print $NF}')
            add_result "Port:$name" "SUCCESS" "Port $port en écoute" "PID/Processus: $pid_info"
            print_result "Port:$name" "SUCCESS" "Port $port en écoute" "PID/Processus: $pid_info"
        else
            add_result "Port:$name" "WARNING" "Port $port non détecté en écoute" "Le service peut ne pas être démarré ou utiliser un autre port"
            print_result "Port:$name" "WARNING" "Port $port non détecté en écoute" "Le service peut ne pas être démarré ou utiliser un autre port"
        fi
    done

    # Afficher tous les ports en écoute pour debug
    local all_ports=$(echo "$listening_ports" | awk '{print $4}' | grep -oE ':[0-9]+' | sort -u | tr '\n' ' ')
    add_result "Ports:All" "SUCCESS" "Ports en écoute détectés" "$all_ports"
}

check_nginx() {
    log_section "Vérification de Nginx"

    # Test de configuration
    if command_exists nginx; then
        local nginx_test
        if nginx_test=$(nginx -t 2>&1); then
            add_result "Nginx:Config" "SUCCESS" "Configuration Nginx valide" "$nginx_test"
            print_result "Nginx:Config" "SUCCESS" "Configuration Nginx valide" "$nginx_test"
        else
            add_result "Nginx:Config" "FAILED" "Configuration Nginx invalide" "$nginx_test"
            print_result "Nginx:Config" "FAILED" "Configuration Nginx invalide" "$nginx_test"
        fi
    else
        add_result "Nginx:Config" "FAILED" "Nginx non installé ou pas dans PATH"
        print_result "Nginx:Config" "FAILED" "Nginx non installé ou pas dans PATH"
    fi

    # Statut systemd
    if command_exists systemctl; then
        local nginx_status
        nginx_status=$(systemctl is-active nginx 2>/dev/null || echo "inactive")
        local nginx_enabled
        nginx_enabled=$(systemctl is-enabled nginx 2>/dev/null || echo "disabled")

        case "$nginx_status" in
            "active")
                add_result "Nginx:Service" "SUCCESS" "Service Nginx actif" "Enabled: $nginx_enabled"
                print_result "Nginx:Service" "SUCCESS" "Service Nginx actif" "Enabled: $nginx_enabled"
                ;;
            "inactive"|"failed")
                add_result "Nginx:Service" "FAILED" "Service Nginx inactif/échoué" "Status: $nginx_status, Enabled: $nginx_enabled"
                print_result "Nginx:Service" "FAILED" "Service Nginx inactif/échoué" "Status: $nginx_status, Enabled: $nginx_enabled"
                ;;
            *)
                add_result "Nginx:Service" "WARNING" "Service Nginx dans un état inattendu" "Status: $nginx_status, Enabled: $nginx_enabled"
                print_result "Nginx:Service" "WARNING" "Service Nginx dans un état inattendu" "Status: $nginx_status, Enabled: $nginx_enabled"
                ;;
        esac
    else
        add_result "Nginx:Service" "WARNING" "systemctl non disponible, impossible de vérifier le service"
        print_result "Nginx:Service" "WARNING" "systemctl non disponible, impossible de vérifier le service"
    fi

    # Vérifier les fichiers de config dans conf.d
    local conf_files=(
        "/etc/nginx/conf.d/api.kivugreen.cd.conf"
        "/etc/nginx/conf.d/kivugreen.cd.conf"
        "/etc/nginx/conf.d/pos.kivugreen.cd.conf"
        "/etc/nginx/conf.d/admin.kivugreen.cd.conf"
    )

    local missing_confs=0
    for conf in "${conf_files[@]}"; do
        if [[ -f "$conf" ]]; then
            add_result "Nginx:Conf:$(basename "$conf")" "SUCCESS" "Fichier de configuration présent" "$conf"
            print_result "Nginx:Conf:$(basename "$conf")" "SUCCESS" "Fichier de configuration présent" "$conf"
        else
            ((missing_confs++))
            add_result "Nginx:Conf:$(basename "$conf")" "FAILED" "Fichier de configuration manquant" "$conf"
            print_result "Nginx:Conf:$(basename "$conf")" "FAILED" "Fichier de configuration manquant" "$conf"
        fi
    done

    if [[ $missing_confs -eq 0 ]]; then
        add_result "Nginx:Confs" "SUCCESS" "Tous les fichiers de configuration sont présents"
    else
        add_result "Nginx:Confs" "FAILED" "$missing_confs fichier(s) de configuration manquant(s)"
    fi
}

check_domains_https() {
    log_section "Vérification des domaines HTTPS"

    for domain in "${DOMAINS[@]}"; do
        local url="https://$domain"
        local http_code
        http_code=$(http_code "$url")

        case "$http_code" in
            200|301|302|304)
                add_result "HTTPS:$domain" "SUCCESS" "Domaine accessible (HTTP $http_code)" "URL: $url"
                print_result "HTTPS:$domain" "SUCCESS" "Domaine accessible (HTTP $http_code)" "URL: $url"
                ;;
            404)
                add_result "HTTPS:$domain" "WARNING" "Domaine accessible mais 404 (HTTP $http_code)" "URL: $url - Page d'accueil ou route racine non configurée"
                print_result "HTTPS:$domain" "WARNING" "Domaine accessible mais 404 (HTTP $http_code)" "URL: $url - Page d'accueil ou route racine non configurée"
                ;;
            500|502|503|504)
                add_result "HTTPS:$domain" "FAILED" "Erreur serveur (HTTP $http_code)" "URL: $url - Problème backend ou proxy"
                print_result "HTTPS:$domain" "FAILED" "Erreur serveur (HTTP $http_code)" "URL: $url - Problème backend ou proxy"
                ;;
            000)
                add_result "HTTPS:$domain" "FAILED" "Domaine inaccessible (timeout/SSL/DNS)" "URL: $url - Vérifier DNS, certificat SSL, pare-feu"
                print_result "HTTPS:$domain" "FAILED" "Domaine inaccessible (timeout/SSL/DNS)" "URL: $url - Vérifier DNS, certificat SSL, pare-feu"
                ;;
            *)
                add_result "HTTPS:$domain" "WARNING" "Réponse HTTP inattendue: $http_code" "URL: $url"
                print_result "HTTPS:$domain" "WARNING" "Réponse HTTP inattendue: $http_code" "URL: $url"
                ;;
        esac
    done
}

check_ssl_certificates() {
    log_section "Vérification des certificats SSL"

    if ! command_exists openssl; then
        add_result "SSL" "WARNING" "OpenSSL non disponible, impossible de vérifier les certificats"
        print_result "SSL" "WARNING" "OpenSSL non disponible, impossible de vérifier les certificats"
        return
    fi

    for domain in "${DOMAINS[@]}"; do
        local cert_info
        # Récupérer les infos du certificat via openssl
        if cert_info=$(echo | openssl s_client -servername "$domain" -connect "$domain:443" 2>/dev/null | openssl x509 -noout -dates -subject -issuer 2>/dev/null); then
            local not_after
            not_after=$(echo "$cert_info" | grep "notAfter" | cut -d= -f2)
            local not_before
            not_before=$(echo "$cert_info" | grep "notBefore" | cut -d= -f2)
            local subject
            subject=$(echo "$cert_info" | grep "subject" | cut -d= -f2-)
            local issuer
            issuer=$(echo "$cert_info" | grep "issuer" | cut -d= -f2-)

            # Calculer jours restants
            local exp_epoch
            exp_epoch=$(date -d "$not_after" +%s 2>/dev/null || date -j -f "%b %d %H:%M:%S %Y %Z" "$not_after" +%s 2>/dev/null || echo "0")
            local now_epoch
            now_epoch=$(date +%s)
            local days_left=0

            if [[ "$exp_epoch" -gt 0 ]]; then
                days_left=$(( (exp_epoch - now_epoch) / 86400 ))
            fi

            local status="SUCCESS"
            local msg="Certificat valide"

            if [[ $days_left -lt 0 ]]; then
                status="FAILED"
                msg="Certificat EXPIRÉ"
            elif [[ $days_left -lt 30 ]]; then
                status="WARNING"
                msg="Certificat expire bientôt ($days_left jours)"
            else
                msg="Certificat valide ($days_left jours restants)"
            fi

            add_result "SSL:$domain" "$status" "$msg" "Expire: $not_after, Émis: $not_before, Sujet: $subject, Émetteur: $issuer"
            print_result "SSL:$domain" "$status" "$msg" "Expire: $not_after, Émis: $not_before, Sujet: $subject, Émetteur: $issuer"
        else
            add_result "SSL:$domain" "FAILED" "Impossible de récupérer le certificat SSL" "Domaine: $domain - Vérifier DNS, certificat, connectivité"
            print_result "SSL:$domain" "FAILED" "Impossible de récupérer le certificat SSL" "Domaine: $domain - Vérifier DNS, certificat, connectivité"
        fi
    done
}

check_api_endpoints() {
    log_section "Test des endpoints API"

    local base_url="https://api.kivugreen.cd"

    for endpoint in "${API_ENDPOINTS[@]}"; do
        local url="${base_url}${endpoint}"
        local http_code
        http_code=$(http_code "$url")

        case "$http_code" in
            200)
                add_result "API:$endpoint" "SUCCESS" "Endpoint accessible (HTTP 200)" "URL: $url"
                print_result "API:$endpoint" "SUCCESS" "Endpoint accessible (HTTP 200)" "URL: $url"
                ;;
            404)
                add_result "API:$endpoint" "WARNING" "Endpoint non trouvé (HTTP 404)" "URL: $url - Route peut ne pas exister ou nécessiter auth"
                print_result "API:$endpoint" "WARNING" "Endpoint non trouvé (HTTP 404)" "URL: $url - Route peut ne pas exister ou nécessiter auth"
                ;;
            401|403)
                add_result "API:$endpoint" "WARNING" "Endpoint protégé (HTTP $http_code)" "URL: $url - Authentification requise"
                print_result "API:$endpoint" "WARNING" "Endpoint protégé (HTTP $http_code)" "URL: $url - Authentification requise"
                ;;
            500|502|503|504)
                add_result "API:$endpoint" "FAILED" "Erreur serveur (HTTP $http_code)" "URL: $url - Problème backend"
                print_result "API:$endpoint" "FAILED" "Erreur serveur (HTTP $http_code)" "URL: $url - Problème backend"
                ;;
            000)
                add_result "API:$endpoint" "FAILED" "Endpoint inaccessible (timeout/réseau)" "URL: $url - Vérifier backend, DNS, pare-feu"
                print_result "API:$endpoint" "FAILED" "Endpoint inaccessible (timeout/réseau)" "URL: $url - Vérifier backend, DNS, pare-feu"
                ;;
            *)
                add_result "API:$endpoint" "WARNING" "Réponse HTTP inattendue: $http_code" "URL: $url"
                print_result "API:$endpoint" "WARNING" "Réponse HTTP inattendue: $http_code" "URL: $url"
                ;;
        esac
    done
}

check_logs() {
    log_section "Vérification des logs récents (erreurs)"

    # Logs PM2
    if command_exists pm2; then
        log_info "Vérification des logs PM2 (dernières 100 lignes)..."
        local pm2_logs
        pm2_logs=$(pm2 logs --lines 100 --nostream 2>/dev/null || echo "")

        local pm2_error_count
        pm2_error_count=$(echo "$pm2_logs" | grep -iE "(error|exception|fatal|crash|uncaught)" | wc -l)

        if [[ $pm2_error_count -eq 0 ]]; then
            add_result "Logs:PM2" "SUCCESS" "Aucune erreur détectée dans les logs PM2 récents"
            print_result "Logs:PM2" "SUCCESS" "Aucune erreur détectée dans les logs PM2 récents"
        elif [[ $pm2_error_count -lt 5 ]]; then
            add_result "Logs:PM2" "WARNING" "$pm2_error_count erreur(s) détectée(s) dans les logs PM2 récents"
            print_result "Logs:PM2" "WARNING" "$pm2_error_count erreur(s) détectée(s) dans les logs PM2 récents"
            # Afficher les premières erreurs
            echo "$pm2_logs" | grep -iE "(error|exception|fatal|crash|uncaught)" | head -3 | while IFS= read -r line; do
                echo "  - $line"
            done
        else
            add_result "Logs:PM2" "FAILED" "$pm2_error_count erreurs détectées dans les logs PM2 récents"
            print_result "Logs:PM2" "FAILED" "$pm2_error_count erreurs détectées dans les logs PM2 récents"
            echo "$pm2_logs" | grep -iE "(error|exception|fatal|crash|uncaught)" | head -5 | while IFS= read -r line; do
                echo "  - $line"
            done
        fi
    else
        add_result "Logs:PM2" "WARNING" "PM2 non disponible, impossible de vérifier les logs"
        print_result "Logs:PM2" "WARNING" "PM2 non disponible, impossible de vérifier les logs"
    fi

    # Logs Nginx (error.log)
    local nginx_error_log="/var/log/nginx/error.log"
    if [[ -f "$nginx_error_log" ]]; then
        local nginx_errors
        nginx_errors=$(tail -100 "$nginx_error_log" 2>/dev/null | grep -iE "(error|crit|alert|emerg)" | wc -l)

        if [[ $nginx_errors -eq 0 ]]; then
            add_result "Logs:Nginx" "SUCCESS" "Aucune erreur critique dans les logs Nginx récents"
            print_result "Logs:Nginx" "SUCCESS" "Aucune erreur critique dans les logs Nginx récents"
        elif [[ $nginx_errors -lt 5 ]]; then
            add_result "Logs:Nginx" "WARNING" "$nginx_errors erreur(s) dans les logs Nginx récents"
            print_result "Logs:Nginx" "WARNING" "$nginx_errors erreur(s) dans les logs Nginx récents"
            tail -100 "$nginx_error_log" | grep -iE "(error|crit|alert|emerg)" | head -3 | while IFS= read -r line; do
                echo "  - $line"
            done
        else
            add_result "Logs:Nginx" "FAILED" "$nginx_errors erreurs dans les logs Nginx récents"
            print_result "Logs:Nginx" "FAILED" "$nginx_errors erreurs dans les logs Nginx récents"
            tail -100 "$nginx_error_log" | grep -iE "(error|crit|alert|emerg)" | head -5 | while IFS= read -r line; do
                echo "  - $line"
            done
        fi
    else
        add_result "Logs:Nginx" "WARNING" "Fichier de log Nginx non trouvé: $nginx_error_log"
        print_result "Logs:Nginx" "WARNING" "Fichier de log Nginx non trouvé: $nginx_error_log"
    fi

    # Logs Nginx access.log (codes 5xx)
    local nginx_access_log="/var/log/nginx/access.log"
    if [[ -f "$nginx_access_log" ]]; then
        local nginx_5xx
        nginx_5xx=$(tail -200 "$nginx_access_log" 2>/dev/null | awk '$9 ~ /^5[0-9][0-9]$/' | wc -l)

        if [[ $nginx_5xx -eq 0 ]]; then
            add_result "Logs:Nginx:5xx" "SUCCESS" "Aucune erreur 5xx dans les accès récents"
            print_result "Logs:Nginx:5xx" "SUCCESS" "Aucune erreur 5xx dans les accès récents"
        elif [[ $nginx_5xx -lt 10 ]]; then
            add_result "Logs:Nginx:5xx" "WARNING" "$nginx_5xx erreur(s) 5xx dans les 200 dernières requêtes"
            print_result "Logs:Nginx:5xx" "WARNING" "$nginx_5xx erreur(s) 5xx dans les 200 dernières requêtes"
        else
            add_result "Logs:Nginx:5xx" "FAILED" "$nginx_5xx erreurs 5xx dans les 200 dernières requêtes"
            print_result "Logs:Nginx:5xx" "FAILED" "$nginx_5xx erreurs 5xx dans les 200 dernières requêtes"
        fi
    fi
}

check_disk_space() {
    log_section "Vérification de l'espace disque"

    local paths=(
        "/var/www/kivugreen"
        "/var/log/nginx"
        "/"
    )

    for path in "${paths[@]}"; do
        if [[ -d "$path" ]]; then
            local df_output
            df_output=$(df -h "$path" 2>/dev/null | tail -1)
            local usage_pct
            usage_pct=$(echo "$df_output" | awk '{print $5}' | sed 's/%//')
            local available
            available=$(echo "$df_output" | awk '{print $4}')

            local status="SUCCESS"
            local msg="Espace disque OK"

            if [[ $usage_pct -gt 90 ]]; then
                status="FAILED"
                msg="Espace disque critique (>90%)"
            elif [[ $usage_pct -gt 80 ]]; then
                status="WARNING"
                msg="Espace disque faible (>80%)"
            fi

            add_result "Disk:$path" "$status" "$msg" "Utilisation: ${usage_pct}%, Disponible: $available"
            print_result "Disk:$path" "$status" "$msg" "Utilisation: ${usage_pct}%, Disponible: $available"
        fi
    done
}

check_memory_cpu() {
    log_section "Vérification mémoire et CPU"

    # Mémoire
    if command_exists free; then
        local mem_info
        mem_info=$(free -h | grep "Mem:")
        local mem_total
        mem_total=$(echo "$mem_info" | awk '{print $2}')
        local mem_used
        mem_used=$(echo "$mem_info" | awk '{print $3}')
        local mem_available
        mem_available=$(echo "$mem_info" | awk '{print $7}')

        add_result "System:Memory" "SUCCESS" "Mémoire système" "Total: $mem_total, Utilisée: $mem_used, Disponible: $mem_available"
        print_result "System:Memory" "SUCCESS" "Mémoire système" "Total: $mem_total, Utilisée: $mem_used, Disponible: $mem_available"
    fi

    # CPU load
    if [[ -f /proc/loadavg ]]; then
        local load
        load=$(cat /proc/loadavg | awk '{print $1", "$2", "$3}')
        add_result "System:Load" "SUCCESS" "Charge système (1m, 5m, 15m)" "$load"
        print_result "System:Load" "SUCCESS" "Charge système (1m, 5m, 15m)" "$load"
    fi
}

# ----------------------------------------------------------------------------
# Génération du rapport
# ----------------------------------------------------------------------------

generate_report() {
    log_section "RAPPORT DE DIAGNOSTIC"

    local success_count=0
    local warning_count=0
    local failed_count=0

    for result in "${RESULTS[@]}"; do
        local status
        status=$(echo "$result" | jq -r '.status')
        case "$status" in
            SUCCESS) ((success_count++)) ;;
            WARNING) ((warning_count++)) ;;
            FAILED) ((failed_count++)) ;;
        esac
    done

    echo -e "\n${BOLD}Résumé:${NC}"
    echo -e "  ${GREEN}SUCCESS: $success_count${NC}"
    echo -e "  ${YELLOW}WARNING: $warning_count${NC}"
    echo -e "  ${RED}FAILED: $failed_count${NC}"
    echo -e "  ${BOLD}Statut global: $OVERALL_STATUS${NC}"

    if [[ "$OVERALL_STATUS" == "SUCCESS" ]]; then
        log_success "✅ Déploiement opérationnel - Tous les composants fonctionnent correctement"
    elif [[ "$OVERALL_STATUS" == "WARNING" ]]; then
        log_warning "⚠️ Déploiement partiellement opérationnel - Des avertissements nécessitent une attention"
    else
        log_error "❌ Déploiement échoué - Des composants critiques sont en panne"
    fi
}

generate_json() {
    local json_array="[$(IFS=,; echo "${RESULTS[*]}")]"
    local summary="$(jq -n \
        --arg overall "$OVERALL_STATUS" \
        --argjson results "$json_array" \
        '{overall_status: $overall, timestamp: now|todateiso8601, results: $results}')"
    echo "$summary"
}

# ----------------------------------------------------------------------------
# Fonction principale
# ----------------------------------------------------------------------------

main() {
    # Parser les arguments
    for arg in "$@"; do
        case "$arg" in
            --json)
                JSON_OUTPUT=true
                ;;
            --help|-h)
                echo "Usage: $0 [--json]"
                echo "  --json    Sortie au format JSON pour intégration CI/CD"
                exit 0
                ;;
            *)
                log_error "Argument inconnu: $arg"
                echo "Usage: $0 [--json]"
                exit 1
                ;;
        esac
    done

    # Vérifier jq pour JSON
    if [[ "$JSON_OUTPUT" == true ]] && ! command_exists jq; then
        log_error "jq est requis pour le mode JSON mais n'est pas installé"
        exit 1
    fi

    echo -e "${BOLD}========================================${NC}"
    echo -e "${BOLD}  HewAgri-Ecommerce Production Health Check${NC}"
    echo -e "${BOLD}========================================${NC}"
    echo "Timestamp: $(date -Iseconds)"
    echo "Hostname: $(hostname)"
    echo "User: $(whoami)"
    echo ""

    # Exécuter toutes les vérifications
    check_directories
    check_pm2
    check_ports
    check_nginx
    check_domains_https
    check_ssl_certificates
    check_api_endpoints
    check_logs
    check_disk_space
    check_memory_cpu

    # Générer le rapport
    if [[ "$JSON_OUTPUT" == true ]]; then
        generate_json
    else
        generate_report
    fi

    # Code de sortie selon le statut global
    case "$OVERALL_STATUS" in
        SUCCESS) exit 0 ;;
        WARNING) exit 1 ;;
        FAILED) exit 2 ;;
    esac
}

# ----------------------------------------------------------------------------
# Point d'entrée
# ----------------------------------------------------------------------------
main "$@"