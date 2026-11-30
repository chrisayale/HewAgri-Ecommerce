# Production Health Check - HewAgri-Ecommerce

Script de diagnostic complet en lecture seule pour l'environnement de production.

## 📋 Fonctionnalités

Le script vérifie :
1. **Répertoires de déploiement** - Présence et contenu des 4 répertoires
2. **Processus PM2** - Statut, redémarrages, mémoire, CPU
3. **Ports d'écoute** - Ports attendus (3000-3003) et détection automatique
4. **Nginx** - Configuration (`nginx -t`), statut systemd, fichiers de config
5. **Domaines HTTPS** - Accessibilité des 4 domaines (200/3xx/404/5xx)
6. **Certificats SSL** - Validité, expiration, émetteur
7. **Endpoints API** - `/health`, `/api/status`, `/api/products`, `/api/categories`
8. **Logs récents** - Erreurs PM2, Nginx error.log, codes 5xx dans access.log
9. **Espace disque** - Utilisation sur `/var/www/kivugreen`, `/var/log/nginx`, `/`
10. **Ressources système** - Mémoire, charge CPU

## 🚀 Utilisation

### Sur le serveur de production

```bash
# 1. Copier le script sur le serveur
scp deploy/diagnostics/production-health-check.sh user@server:/tmp/

# 2. Se connecter au serveur
ssh user@server

# 3. Rendre exécutable et lancer
chmod +x /tmp/production-health-check.sh
sudo /tmp/production-health-check.sh
```

> **Note** : `sudo` est recommandé pour accéder aux logs Nginx (`/var/log/nginx/`) et exécuter `nginx -t`.

### Modes de sortie

```bash
# Sortie terminal lisible (défaut)
sudo /tmp/production-health-check.sh

# Sortie JSON pour CI/CD / GitHub Actions
sudo /tmp/production-health-check.sh --json
```

### Codes de sortie

| Code | Signification |
|------|---------------|
| `0` | SUCCESS - Tout est opérationnel |
| `1` | WARNING - Avertissements, mais fonctionnement global |
| `2` | FAILED - Composants critiques en panne |

## 📊 Exemple de sortie terminal

```
========================================
  HewAgri-Ecommerce Production Health Check
========================================
Timestamp: 2026-11-30T15:30:45+00:00
Hostname: prod-server
User: root

=== Vérification des répertoires de déploiement ===
[INFO] Backend API: Répertoire présent
  Details: Chemin: /var/www/kivugreen/backend, Fichiers: 247
[SUCCESS] Frontend E-commerce: Répertoire présent
  Details: Chemin: /var/www/kivugreen/frontend, Fichiers: 189
...

=== Vérification des processus PM2 ===
[SUCCESS] PM2:api: Processus en ligne
  Details: Redémarrages: 0, RAM: 156MB, CPU: 2.3%
...

=== Vérification des domaines HTTPS ===
[SUCCESS] HTTPS:api.kivugreen.cd: Domaine accessible (HTTP 200)
...

=== RAPPORT DE DIAGNOSTIC ===
Résumé:
  SUCCESS: 23
  WARNING: 2
  FAILED: 0
  Statut global: SUCCESS

✅ Déploiement opérationnel - Tous les composants fonctionnent correctement
```

## 📄 Exemple de sortie JSON

```json
{
  "overall_status": "SUCCESS",
  "timestamp": "2026-11-30T15:30:45Z",
  "results": [
    {
      "component": "Backend API",
      "status": "SUCCESS",
      "message": "Répertoire présent",
      "details": "Chemin: /var/www/kivugreen/backend, Fichiers: 247"
    },
    ...
  ]
}
```

## 🔧 Intégration GitHub Actions

```yaml
# .github/workflows/health-check.yml
name: Production Health Check

on:
  schedule:
    - cron: '0 */6 * * *'  # Toutes les 6 heures
  workflow_dispatch:

jobs:
  health-check:
    runs-on: ubuntu-latest
    steps:
      - name: Run health check on production
        uses: appleboy/ssh-action@v1.0.3
        with:
          host: ${{ secrets.SSH_HOST }}
          port: ${{ secrets.SSH_PORT }}
          username: ${{ secrets.SSH_USER }}
          key: ${{ secrets.SSH_PRIVATE_KEY }}
          script: |
            chmod +x /tmp/production-health-check.sh
            sudo /tmp/production-health-check.sh --json > /tmp/health-report.json
            cat /tmp/health-report.json

      - name: Upload health report
        uses: actions/upload-artifact@v4
        with:
          name: production-health-report
          path: /tmp/health-report.json
```

## ⚠️ Contraintes respectées

- ✅ **Lecture seule** : Aucune modification de fichiers, configs ou services
- ✅ **Pas de redémarrage** : Aucun `systemctl restart`, `pm2 reload`, etc.
- ✅ **Pas de secrets** : N'affiche jamais le contenu des `.env` ou clés privées
- ✅ **Pas de suppression** : Aucun `rm`, `clean`, `purge`
- ✅ **Endpoints optionnels** : Un endpoint 404 ne fait pas échouer le diagnostic global
- ✅ **Dépendances minimales** : `bash`, `curl`, `jq`, `openssl`, `pm2`, `nginx`, `systemctl`, `ss`/`netstat`, `df`, `free`

## 📝 Prérequis sur le serveur

```bash
# Ubuntu/Debian
sudo apt-get update && sudo apt-get install -y curl jq openssl pm2 nginx

# Vérifier que les commandes sont disponibles
which bash curl jq openssl pm2 nginx systemctl ss df free
```

## 🔒 Sécurité

- Le script ne nécessite **aucun privilège root** pour la plupart des vérifications
- `sudo` est seulement requis pour :
  - `nginx -t` (test de config)
  - Lecture de `/var/log/nginx/error.log` et `access.log`
  - `systemctl is-active nginx`
- Peut être exécuté par un utilisateur avec droits `sudo` limités à ces commandes

## 📞 Support

En cas de problème :
1. Vérifier les prérequis ci-dessus
2. Exécuter avec `bash -x` pour debug : `bash -x production-health-check.sh`
3. Consulter les logs d'erreur affichés par le script