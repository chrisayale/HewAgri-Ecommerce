# Mise en production — version décembre 2026

Branche à livrer : `feature/credit-scoring` (contient `origin/main` : la fusion dans `main` est une avance rapide).
**Un push sur `main` déclenche le déploiement automatique** (`.github/workflows/deploy.yml` : backend, e-commerce, admin, POS web).
La CI ne touche **jamais** à la base de données : les migrations se font à la main, **avant** le push.

> **État réel du serveur (vérifié le 16/12/2026, `server.kivugreen.cd`, 95.216.18.142)**
> - L'API utilise la base **`kivugreen_dev`** (utilisateur `kgreen_dev_user`) du conteneur Docker `kivugreen-db` (MySQL 8.4) : `config/local.ts` l'emporte sur `default.ts`. La base `EcomProd` n'existe pas.
> - Le client `mysql`/`mysqldump` n'est pas installé sur l'hôte : passer par `docker exec kivugreen-db …`.
> - La base était vide (26 tables, 0 ligne). Elle a été **initialisée le 16/12** : sauvegarde `backups/kivugreen_dev-avant-init-20261216-152244.sql.gz`, schéma complet (`initialiser-base.js --schema`, 46 tables), 31 migrations (deux passes OK), 8 rôles. Schéma identique à celui de dev, colonne par colonne. **L'étape 3 ci-dessous est donc déjà faite** pour cette version.
> - Reste à créer le super-admin : `SUPERADMIN_NOM=… SUPERADMIN_PRENOM=… SUPERADMIN_EMAIL=… SUPERADMIN_PHONE=… SUPERADMIN_FICHIER=/home/kivugreen/superadmin.txt node ../initialiser-base.js --super-admin` depuis `release-2026-12/backend` (mot de passe généré dans le fichier, chmod 600).
> - Le backend lit `config/*.ts` via ts-node : il lui faut `tsconfig.json` à côté (la CI ne l'envoie pas, elle réutilise celui du serveur).
> - Les domaines publics ne sont pas servis : le Caddy du serveur (projet réservation de bus, `guv.kivugreen.cd`) ne connaît pas les hôtes Kivugreen et nginx est arrêté ; derrière Cloudflare, cela donne une boucle de redirections 308.

## Contenu de la version (70 commits depuis `main`)

- Crédit : scoring, analyse par saison, cash-flow, dossiers banque (PDF, QR de vérification), espace banque.
- Coopératives : cycle de vie, formalisation, finances, carte, multi-appartenance des membres, KYC.
- Stock : approvisionnement validé, lots FIFO/FEFO par saison, contrôle qualité, frais de transfert.
- E-commerce : passage en caisse par zones de livraison, vente en gros par emballage (sac bande rouge…), transport payé par sac, factures et bons de livraison PDF, « Mes achats ».
- Reversements aux coopératives, rétributions des membres, audit des SMS de livraison.

## 0. À régler avant de déployer (bloquant)

1. **Mots de passe exposés** : `test-coop-passwords.csv` est suivi par git et poussé sur GitHub ; il contient les identifiants de `admin@kivugreen.cd` (SUPER_ADMIN) et `cto@kivugreen.cd`. S'ils sont utilisés en production : **les changer**, puis retirer le fichier du dépôt.
2. **Zones de livraison** : la base de production n'en a aucune (les exemples ne sont insérés qu'en dev). Sans zone, **aucun client ne peut payer sur l'e-commerce**. Préparer la liste des villes, forfaits et prix par sac, et la saisir dans l'admin juste après le déploiement (Paramètres › Configuration › Zones de livraison), avant d'annoncer la version.
3. **CI** : l'étape « Verify SSH Key » de `deploy.yml` affiche les 200 premiers caractères de la clé SSH privée dans les logs GitHub. À supprimer (et changer la clé si les logs sont accessibles à d'autres).

## 1. Préparer le serveur (utilisateur `kivugreen`)

```bash
node -v && pm2 -v && mysqldump --version   # Node 20+, PM2, client MySQL
pm2 list                                   # état avant déploiement
df -h /var/www                             # place pour la sauvegarde de la base
```

## 2. Copier le kit de migration

Depuis le poste (racine du dépôt) :

```bash
R=/var/www/kivugreen/release-2026-12
ssh kivugreen@SERVEUR "mkdir -p $R/scripts"
scp deploy/release/migrer-base.sh deploy/release/migrations.txt kivugreen@SERVEUR:$R/
scp $(sed -E '/^\s*(#|$)/d; s#^#Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main/#' deploy/release/migrations.txt) kivugreen@SERVEUR:$R/scripts/
```

## 3. Migrations (31 scripts, ordre dans `migrations.txt`)

Toutes sont rejouables (tables et colonnes déjà présentes ignorées ; les compléments de données ne touchent que des valeurs NULL). Testées deux fois de suite sans erreur sur une copie de la base de dev.

```bash
cd /var/www/kivugreen/release-2026-12
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=EcomProd DB_USER=user_ecomProd
read -s DB_PASSWORD && export DB_PASSWORD

./migrer-base.sh --verifier     # connexion, tables présentes/absentes, espace disque — ne modifie rien
./migrer-base.sh --repetition   # copie EcomProd -> EcomProd_repetition et y joue tout (droit CREATE requis)
./migrer-base.sh --appliquer    # sauvegarde complète gzip (chmod 600) PUIS migrations sur EcomProd
```

`DB_NAME` est obligatoire : les scripts visent `kivugreen_dev` par défaut.
Le script s'arrête à la première erreur et affiche la commande de restauration.
Points à surveiller dans la répétition : `migrate-cooperative-formalisation.js` et `migrate-cooperative-cycle.js` redéfinissent des ENUM (`forme_juridique`, `statut`) — une valeur existante hors liste ferait échouer le script.

## 4. Déployer le code

Les migrations n'ajoutent que des tables/colonnes : l'ancien backend continue de fonctionner entre l'étape 3 et l'étape 4.

```bash
git checkout main && git merge --ff-only feature/credit-scoring && git push origin main
```

Suivre le workflow « Deploy to Production » dans GitHub Actions.

## 5. Vérifications après déploiement

- `pm2 list` : processus en ligne, `pm2 logs --lines 50` sans erreur SQL (« Unknown column » = migration manquante).
- API : `https://api.kivugreen.cd/api/zoneslivraison` et `/api/emballages` répondent 200.
- E-commerce : marché, fiche produit (onglets origine / fiche technique / livraison), panier → devis, page Mes achats, facture PDF d'une commande existante.
- Admin : Paramètres › Configuration › Zones de livraison et Emballages ; Produits (conditionnement de vente) ; Crédit.
- POS : approvisionnement d'un produit, préparation de commande.

## 6. Retour arrière

- Code : revenir au commit précédent de `main` (`git revert` ou push du commit précédent) — la CI redéploie.
- Base : inutile en général (migrations additives, compatibles avec l'ancien code). En dernier recours : `gunzip < /var/www/kivugreen/backups/EcomProd-avant-version-….sql.gz | mysql -u user_ecomProd -p EcomProd` (perd les écritures faites depuis la sauvegarde).

## Notes

- Variables d'environnement : aucune nouvelle variable requise par cette version.
- `Hewagreen-administration-Frontend/.env.production.example` corrigé : `NEXT_PUBLIC_BASE_URL=https://api.kivugreen.cd` sans `/api` (les liens du code commencent déjà par `api/`, comme dans la CI).
