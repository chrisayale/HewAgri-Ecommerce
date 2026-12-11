# KivuGreen · HewAgri — Générateur de dossiers de crédit

Ce module permet à la plateforme **HewAgri Kivugreen** de produire seule les dossiers
de crédit remis aux institutions financières, à partir des données déjà collectées
(ventes avec code de livraison, parcelles GPS, KYC, vie coopérative…).

Deux modèles de dossier sont fournis :

| Type | Exemple | Résultat |
|---|---|---|
| **Membre** (agricultrice ou agriculteur) | `exemples/membre_pascaline.json` | 71/100 · classe B · capacité 1,28 × |
| **Coopérative** | `exemples/cooperative_wa_mama.json` | 82/100 · classe A · capacité 1,96 × |

Pour chaque dossier, le module :

1. **calcule** les ventes, charges et marges par saison (A, B, C), la part de ventes vérifiées,
   le flux disponible, la **capacité de remboursement** et le **montant maximal soutenable** ;
2. **note** le dossier avec le **modèle de score V1.0** (6 critères, sur 100, classes A à E) et mesure
   la **confiance** (complétude des données) ;
3. **rédige** la lecture rapide pour le comité de crédit : points forts, points de vigilance,
   **recommandation indicative** et liste des **données manquantes** qui amélioreraient le score ;
4. **produit** un PDF A4 de 4 pages (ou du HTML, ou un JSON pour une API ou un tableau de bord de la banque),
   avec une **référence de vérification** (empreinte SHA-256 des données + QR code) : toute modification
   des chiffres après émission change cette référence.

> La décision de crédit appartient toujours à l’institution financière : le score et la
> recommandation sont indicatifs.

---

## Installation

```bash
pip install jinja2 qrcode
```

```bash
npm install playwright && npx playwright install chromium
```

`qrcode` est facultatif (sans lui, seule la référence texte est imprimée).
Node.js + Playwright (Chromium) servent uniquement à convertir le HTML en PDF.

## Utilisation en ligne de commande

```bash
python generer_dossier.py exemples/membre_pascaline.json
```

```bash
python generer_dossier.py exemples/cooperative_wa_mama.json -o sortie/coop.pdf
```

```bash
python generer_dossier.py exemples/membre_pascaline.json --format json
```

## Intégration dans la plateforme

```python
from kivugreen_rapport import analyser, resume, pdf

donnees = construire_dossier_depuis_la_base(membre_id)   # votre code : voir le format ci-dessous
analyse = analyser(donnees)       # calculs + score + recommandation
api = resume(analyse)             # dict JSON : score, classe, capacité, vigilance, recommandation…
pdf(donnees, f"dossiers/{donnees['reference']}.pdf")
```

Exemple d’exposition par API (Flask, FastAPI ou Django se branchent de la même façon) :

```python
@app.post("/api/dossiers-credit")
def creer_dossier(donnees: dict):
    chemin = pdf(donnees, f"/var/kivugreen/dossiers/{donnees['reference']}.pdf")
    return {**resume(analyser(donnees)), "pdf": str(chemin)}
```

## Format des données

Le plus simple est de copier un fichier d’`exemples/` et d’en remplir les champs depuis la base.
Les champs principaux :

| Champ | Contenu |
|---|---|
| `type` | `"membre"` ou `"cooperative"` |
| `reference`, `date_emission`, `lieu_emission`, `taux_usd_cdf` | en-tête du dossier |
| `demo` | `true` imprime le filigrane « DÉMO · DONNÉES FICTIVES » (à mettre à `false` en production) |
| `institution` | nom de la banque destinataire (sinon « [nom de l’institution financière] ») |
| `demandeur` / `cooperative` | identité, localisation, KYC, gouvernance |
| `demande` | montant, coût total (`taux_cout_total`, 0,20 = +20 %), décaissement, `echeances` (dates) |
| `saisons` | par saison : soit `quantite_vendue_kg` × `prix_moyen_cdf`, soit `ventes_cdf` ; `charges` (détail) ou `charges_cdf` ; `ventes_verifiees_pct` ; `rendement_vs_coop_pct` (membre) ou `pertes_pct` (coopérative) |
| `ventes_mensuelles_cdf` | 12 valeurs (janv. → déc.) ; les mois à 0 deviennent « trésorerie tendue » |
| `capacite.lignes` | revenus (`+`) et charges (`-`) hors exploitation, en `mensuel_cdf` ou `annuel_cdf` |
| `credits_anterieurs` | `statut` : `solde`, `en_cours` ou `defaut` ; `retard_max_jours` |
| `garanties` | `valeur_cdf`, ou `pourcentage_credit` (ex. caution de la coopérative à 0,5) |
| `risques` | risques qualitatifs ; le risque « capacité serrée » est ajouté automatiquement |
| `pieces_disponibles` | liste de contrôle (vrai/faux) : alimente la confiance, le KYC et les données manquantes |

## Modèle de score V1.0

Tous les barèmes sont dans `kivugreen_rapport/score.py`, sous forme de tables lisibles.

| Critère | Poids | Ce qui est mesuré |
|---|---|---|
| Comportement de remboursement | 30 | crédits soldés, retard maximal, défauts ; engagements à jour (membre) ou taux de remboursement interne (coopérative) |
| Ratios financiers | 25 | capacité de remboursement (≥ 2,0 : 15 pts … ≥ 1,25 : 10 pts … ≥ 1,0 : 5 pts), marge nette, justificatifs ou comptes audités |
| Production agricole | 15 | saisons actives, part des ventes vérifiées, rendement par rapport à la coopérative (membre) ou pertes après récolte (coopérative) |
| Coopérative / gouvernance | 10 | ancienneté, cotisations et assiduité (membre) ; AG récente, comité, audit (coopérative) |
| Garanties | 10 | couverture du montant demandé + titre foncier écrit (membre) ou assurance récolte (coopérative) |
| KYC et documents | 10 | pièces vérifiées |

Classes : **A** ≥ 80 · **B** ≥ 65 · **C** ≥ 50 · **D** ≥ 35 · **E** < 35.

**Recommandation indicative** (`analyse.py`, fonction `_recommandation`) :

| Situation | Recommandation |
|---|---|
| capacité < 1,0 ou score < 50 | non recommandé en l’état (avec le montant soutenable) |
| capacité < 1,25 ou score < 65 | à renforcer : montant ramené au montant maximal soutenable |
| score ≥ 80 et capacité ≥ 1,5 | éligible, financement recommandé (sous conditions si assurance ou audit manquent) |
| autres cas | recevable, financement possible avec caution et suivi à chaque saison |

Le seuil de capacité (1,25 ×) est la constante `SEUIL_CAPACITE` dans `analyse.py`. Les barèmes doivent être
recalibrés avec la banque partenaire à mesure que l’historique de remboursement réel s’accumule.

## Tests

```bash
python tests/test_analyse.py
```

Les tests vérifient que les deux dossiers de référence retrouvent exactement leurs chiffres
(score, classe, confiance, capacité, couverture), et que la recommandation se dégrade correctement
quand le montant est trop élevé ou en cas de défaut de paiement.

## Arborescence

```
generer_dossier.py          ligne de commande
kivugreen_rapport/
  analyse.py                calculs, complétude, lecture rapide, recommandation
  score.py                  modèle de score V1.0 (barèmes)
  graphiques.py             graphiques SVG et QR code
  rendu.py                  HTML (Jinja2) et PDF
  pdf.js                    conversion PDF avec Chromium
  templates/                gabarits membre, coopérative, en-tête, pied de page, style
exemples/                   les deux dossiers de référence (données fictives)
tests/
```
