#!/usr/bin/env bash
# =============================================================================
# Migrations de base de données d'une version KivuGreen / HewAgri.
#
# La CI (.github/workflows/deploy.yml) déploie le code mais ne touche jamais à
# la base (SYNC_MODELS=false en production) : ces migrations doivent être
# jouées AVANT de déployer le nouveau backend, qui lit les nouvelles colonnes.
#
# Usage (sur le serveur, utilisateur kivugreen, depuis ce dossier) :
#   export DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=EcomProd DB_USER=user_ecomProd
#   read -s DB_PASSWORD && export DB_PASSWORD
#   ./migrer-base.sh --verifier      # connexion + état des migrations, ne modifie rien
#   ./migrer-base.sh --repetition    # copie la base dans ${DB_NAME}_repetition et y joue tout
#   ./migrer-base.sh --appliquer     # SAUVEGARDE complète puis migrations sur DB_NAME
#
# Variables : BACKEND_PATH (défaut /var/www/kivugreen/backend, pour mysql2/dotenv),
#             BACKUP_DIR (défaut /var/www/kivugreen/backups).
# =============================================================================
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
SCRIPTS="${SCRIPTS:-$ICI/scripts}"
BACKEND_PATH="${BACKEND_PATH:-/var/www/kivugreen/backend}"
BACKUP_DIR="${BACKUP_DIR:-/var/www/kivugreen/backups}"
MODE="${1:-}"

rouge() { printf '\033[0;31m%s\033[0m\n' "$*"; }
vert()  { printf '\033[0;32m%s\033[0m\n' "$*"; }
jaune() { printf '\033[1;33m%s\033[0m\n' "$*"; }

case "$MODE" in --verifier|--repetition|--appliquer) ;; *)
  sed -n '2,20p' "$0"; exit 1 ;; esac

# Base explicite obligatoire : les scripts visent kivugreen_dev par défaut.
for v in DB_HOST DB_NAME DB_USER DB_PASSWORD; do
  [ -n "${!v:-}" ] || { rouge "Variable $v manquante (voir l'en-tête du script)."; exit 1; }
done
export DB_PORT="${DB_PORT:-3306}"
[ -d "$BACKEND_PATH/node_modules/mysql2" ] || { rouge "mysql2 introuvable dans $BACKEND_PATH/node_modules (npm ci du backend fait ?)"; exit 1; }
export NODE_PATH="$BACKEND_PATH/node_modules"

MYSQL_OPTS=(-h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER")
export MYSQL_PWD="$DB_PASSWORD"   # évite le mot de passe dans la liste des processus

mapfile -t MIGRATIONS < <(grep -vE '^\s*(#|$)' "$ICI/migrations.txt")
for m in "${MIGRATIONS[@]}"; do [ -f "$SCRIPTS/$m" ] || { rouge "Script absent : $SCRIPTS/$m"; exit 1; }; done

jouer() {   # $1 = base cible
  local cible="$1" n=0
  for m in "${MIGRATIONS[@]}"; do
    n=$((n+1))
    echo; jaune "[$n/${#MIGRATIONS[@]}] $m -> $cible"
    # cwd = dossier des scripts : aucun .env n'y est chargé par dotenv,
    # seules les variables exportées ci-dessus comptent.
    if ! (cd "$SCRIPTS" && DB_NAME="$cible" node "$m"); then
      rouge "ÉCHEC sur $m (base $cible). Arrêt : les migrations suivantes n'ont pas été jouées."
      return 1
    fi
  done
  vert "Les ${#MIGRATIONS[@]} migrations sont passées sur $cible."
}

mysql "${MYSQL_OPTS[@]}" -e "SELECT 1" "$DB_NAME" >/dev/null || { rouge "Connexion impossible à $DB_NAME@$DB_HOST."; exit 1; }
vert "Connecté à $DB_NAME@$DB_HOST:$DB_PORT ($(mysql "${MYSQL_OPTS[@]}" -N -e 'SELECT VERSION()'))"

if [ "$MODE" = "--verifier" ]; then
  echo "Tables : $(mysql "${MYSQL_OPTS[@]}" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME'")"
  for t in __tbl_ecom_zoneslivraison __tbl_ecom_emballages __tbl_ecom_commandeslots __tbl_ecom_fraistransferts; do
    e=$(mysql "${MYSQL_OPTS[@]}" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME' AND table_name='$t'")
    [ "$e" = "1" ] && echo "  présente : $t" || echo "  absente  : $t (sera créée)"
  done
  echo "Espace libre pour la sauvegarde ($BACKUP_DIR) :"; df -h "$(dirname "$BACKUP_DIR")" | tail -1
  exit 0
fi

if [ "$MODE" = "--repetition" ]; then
  COPIE="${DB_NAME}_repetition"
  jaune "Copie de $DB_NAME vers $COPIE (structure + données)…"
  mysql "${MYSQL_OPTS[@]}" -e "CREATE DATABASE IF NOT EXISTS \`$COPIE\` CHARACTER SET utf8mb4"
  mysqldump "${MYSQL_OPTS[@]}" --single-transaction --routines --triggers --no-tablespaces "$DB_NAME" | mysql "${MYSQL_OPTS[@]}" "$COPIE"
  jouer "$COPIE"
  jaune "Copie conservée pour contrôle. À supprimer ensuite : mysql -e 'DROP DATABASE \`$COPIE\`'"
  exit 0
fi

# --appliquer : sauvegarde complète d'abord, jamais de migration sans sauvegarde.
mkdir -p "$BACKUP_DIR"
FICHIER="$BACKUP_DIR/${DB_NAME}-avant-version-$(date +%Y%m%d-%H%M%S).sql.gz"
jaune "Sauvegarde complète -> $FICHIER"
mysqldump "${MYSQL_OPTS[@]}" --single-transaction --routines --triggers --no-tablespaces "$DB_NAME" | gzip > "$FICHIER"
[ -s "$FICHIER" ] && gzip -t "$FICHIER" || { rouge "Sauvegarde vide ou corrompue : arrêt."; exit 1; }
chmod 600 "$FICHIER"
vert "Sauvegarde OK ($(du -h "$FICHIER" | cut -f1))."
if ! jouer "$DB_NAME"; then
  rouge "Restauration si nécessaire : gunzip < '$FICHIER' | mysql -h $DB_HOST -P $DB_PORT -u $DB_USER -p $DB_NAME"
  exit 1
fi
