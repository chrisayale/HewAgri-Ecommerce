#!/usr/bin/env python3
"""Génère le dossier de crédit (PDF, HTML ou JSON d'analyse) à partir d'un fichier JSON.

Exemples :
    python generer_dossier.py exemples/membre_pascaline.json
    python generer_dossier.py exemples/cooperative_wa_mama.json -o sortie/coop.pdf
    python generer_dossier.py exemples/membre_pascaline.json --format json   # analyse seule
"""
import argparse
import json
import sys
from pathlib import Path

from kivugreen_rapport import DonneesInvalides, analyser, html, pdf, resume

# BUG FIX : sur Windows, le terminal (PowerShell/cmd.exe) n'utilise pas
# l'UTF-8 par défaut (encodage cp1252) mais les messages ci-dessous
# contiennent des caractères Unicode (· → ×). Sans ce correctif, le script
# plante avec UnicodeEncodeError sur le print() final - APRÈS avoir déjà
# écrit le dossier avec succès, ce qui est trompeur (l'utilisateur voit une
# erreur alors que le PDF/HTML/JSON a bien été généré).
for _flux in (sys.stdout, sys.stderr):
    try:
        _flux.reconfigure(encoding="utf-8")
    except Exception:
        pass


def main() -> int:
    ap = argparse.ArgumentParser(description="Dossier de crédit HewAgri Kivugreen")
    ap.add_argument("donnees", help="fichier JSON du dossier (membre ou coopérative)")
    ap.add_argument("-o", "--sortie", help="fichier de sortie (par défaut : sortie/<référence>.<format>)")
    ap.add_argument("-f", "--format", choices=["pdf", "html", "json"], default="pdf")
    args = ap.parse_args()

    src = Path(args.donnees)
    donnees = json.loads(src.read_text(encoding="utf-8"))

    # Garde-fou : un dossier marqué "demo" (données fictives) ne doit jamais
    # être transmis par erreur à une institution financière. Le filigrane
    # est déjà posé dans le PDF/HTML (voir templates/) ; cet avertissement
    # couvre aussi les exports JSON, où il n'y a pas de filigrane visible.
    if donnees.get("demo"):
        print("ATTENTION : dossier DÉMO (données fictives) - ne pas transmettre à une institution financière.",
              file=sys.stderr)

    try:
        sortie = Path(args.sortie or f"sortie/{donnees['reference']}.{args.format}")
    except KeyError:
        raise DonneesInvalides("Champ obligatoire manquant : 'reference'.")
    sortie.parent.mkdir(parents=True, exist_ok=True)

    if args.format == "json":
        sortie.write_text(json.dumps(resume(analyser(donnees)), ensure_ascii=False, indent=2), encoding="utf-8")
    elif args.format == "html":
        sortie.write_text(html(donnees, src.parent), encoding="utf-8")
    else:
        pdf(donnees, sortie, src.parent)

    r = resume(analyser(donnees))
    print(f"{donnees['reference']} · score {r['score']}/100 (classe {r['classe']}) · "
          f"capacité {r['capacite_remboursement']} × · {r['recommandation']['niveau']}")
    print(f"→ {sortie}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except DonneesInvalides as e:
        # Message clair plutôt qu'une trace Python brute : ce script est
        # aussi appelé sur des données assemblées automatiquement depuis la
        # base (mapping à construire côté plateforme), pas seulement sur les
        # fichiers d'exemple relus à la main.
        print(f"Dossier invalide : {e}", file=sys.stderr)
        sys.exit(2)
    except json.JSONDecodeError as e:
        print(f"Fichier JSON illisible : {e}", file=sys.stderr)
        sys.exit(2)
