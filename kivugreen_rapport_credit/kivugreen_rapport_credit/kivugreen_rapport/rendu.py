"""Rendu HTML (Jinja2) et conversion PDF (Chromium via Playwright)."""
from __future__ import annotations

import base64
import calendar
import json
import mimetypes
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from . import formats as F
from . import graphiques as G
from .analyse import CHARGES_LIBELLES, analyser

ICI = Path(__file__).parent
GABARITS = ICI / "templates"

TITRES = {"membre": "DOSSIER DE CRÉDIT · MEMBRE", "cooperative": "DOSSIER DE CRÉDIT · COOPÉRATIVE"}


def _env() -> Environment:
    env = Environment(loader=FileSystemLoader(GABARITS), autoescape=select_autoescape(["html"]))
    env.filters.update(
        cdf=F.cdf, nombre=F.nombre, pct=F.pct, ratio=F.ratio, signe_pct=F.signe_pct,
        date_courte=F.date_courte, date_longue=F.date_longue, date_jj_mm=F.date_jj_mm,
        mois_annee=F.mois_annee,
    )
    return env


def _position_annee(d) -> float:
    """Position d'une date dans l'année (0..1) pour la frise du calendrier."""
    d = F.to_date(d)
    jours = calendar.monthrange(d.year, d.month)[1]
    return (d.month - 1 + d.day / jours) / 12


def _plages(mois: list[int]) -> list[tuple[int, int]]:
    """[2,3,4,9,10,11] -> [(2,5), (9,12)] (mois indexés 0..11, fin exclue)."""
    out, debut, prec = [], None, None
    for m in sorted(mois):
        if debut is None:
            debut = prec = m
        elif m == prec + 1:
            prec = m
        else:
            out.append((debut, prec + 1))
            debut = prec = m
    if debut is not None:
        out.append((debut, prec + 1))
    return out


def _calendrier(a: dict) -> dict:
    dm = a["demande"]
    annee = F.to_date(dm["date_decaissement"]).year
    bandes = [
        {"debut": 0, "fin": 1, "libelle": "A", "classe": "sA"},
        {"debut": 1, "fin": 6, "libelle": "Saison B (févr. – juin)", "classe": "sB"},
        {"debut": 6, "fin": 8, "libelle": "Saison C", "classe": "sC"},
        {"debut": 8, "fin": 12, "libelle": f"Saison A {annee}/{str(annee + 1)[2:]} (sept. – janv.)", "classe": "sA"},
    ]
    marques = [{"pos": _position_annee(dm["date_decaissement"]), "libelle": "Décaissement",
                "date": F.date_jj_mm(dm["date_decaissement"]), "type": "dec"}]
    for i, e in enumerate(dm["echeances"], 1):
        marques.append({"pos": _position_annee(e), "libelle": f"Éch. {i}", "date": F.date_jj_mm(e), "type": "ech"})
    return {"mois": F.MOIS_COURTS, "bandes": bandes, "tendus": _plages(a["mois_tendus"]), "marques": marques}


def _photo(chemin: str | None, base: Path | None) -> str | None:
    if not chemin:
        return None
    if chemin.startswith("data:"):
        return chemin
    p = Path(chemin)
    if not p.is_absolute() and base:
        p = base / p
    if not p.exists():
        return None
    mime = mimetypes.guess_type(p.name)[0] or "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(p.read_bytes()).decode()}"


def contexte(donnees: dict, dossier_source: Path | None = None) -> dict:
    a = analyser(donnees)
    s = a["saisons"]
    a["graph_saisons"] = G.barres_groupees(
        [f"Saison {x['code']}" for x in s],
        [("Ventes", G.VERT, [x["ventes"] / 1e6 for x in s]),
         ("Charges", G.ORANGE, [x["charges_total"] / 1e6 for x in s]),
         ("Marge", G.SOMBRE, [x["marge"] / 1e6 for x in s])])
    a["graph_mensuel"] = G.barres_mensuelles([v / 1e6 for v in a["ventes_mensuelles"]])
    a["calendrier"] = _calendrier(a)
    verif = donnees.get("url_verification")
    contenu_qr = f"{verif}?ref={donnees['reference']}&h={a['empreinte']}" if verif else f"{donnees['reference']}|{a['empreinte']}"
    a["qr"] = G.qr_svg(contenu_qr)
    a["charges_libelles"] = CHARGES_LIBELLES
    a["titre"] = TITRES[a["type"]]
    a["usd"] = lambda x: F.usd(x, a["taux"])
    if a["type"] == "membre":
        a["photo"] = _photo(donnees["demandeur"].get("photo"), dossier_source)
    return a


def html(donnees: dict, dossier_source: Path | None = None) -> str:
    a = contexte(donnees, dossier_source)
    css = (GABARITS / "style.css").read_text(encoding="utf-8")
    return _env().get_template(f"{a['type']}.html").render(a=a, d=donnees, css=css)


def _entete_pied(donnees: dict) -> tuple[str, str]:
    env = _env()
    titre = TITRES[donnees["type"]]
    entete = env.get_template("_entete.html").render(d=donnees, titre=titre)
    pied = env.get_template("_pied.html").render(d=donnees)
    return entete, pied


def pdf(donnees: dict, sortie: str | os.PathLike, dossier_source: Path | None = None) -> Path:
    """Écrit le PDF du dossier. Nécessite Node.js et le paquet `playwright`
    (Chromium). Renvoie le chemin du PDF."""
    sortie = Path(sortie)
    sortie.parent.mkdir(parents=True, exist_ok=True)
    page_html = html(donnees, dossier_source)
    entete, pied = _entete_pied(donnees)
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js introuvable : installez Node et `npm i playwright` pour produire le PDF.")
    with tempfile.TemporaryDirectory() as tmp:
        f_html = Path(tmp) / "dossier.html"
        f_html.write_text(page_html, encoding="utf-8")
        f_cfg = Path(tmp) / "cfg.json"
        f_cfg.write_text(json.dumps({"html": str(f_html), "pdf": str(sortie.resolve()),
                                     "entete": entete, "pied": pied}), encoding="utf-8")
        r = subprocess.run([node, str(ICI / "pdf.js"), str(f_cfg)], capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"Échec de la conversion PDF :\n{r.stderr or r.stdout}")
    return sortie
