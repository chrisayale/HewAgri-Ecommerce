"""Graphiques SVG intégrés (aucune dépendance externe)."""
from __future__ import annotations

import math

from .formats import MOIS_COURTS, nombre

VERT = "#23704a"
ORANGE = "#d4780f"
SOMBRE = "#13281f"
GRILLE = "#e3e7e4"
TEXTE = "#5b6560"


def _echelle(maxi: float, n: int = 4) -> tuple[float, float]:
    """Maximum « rond » de l'axe et pas, pour n intervalles."""
    if maxi <= 0:
        return 1.0, 0.25
    brut = maxi / n
    puiss = 10 ** math.floor(math.log10(brut))
    for m in (1, 1.5, 2, 2.5, 5, 10):
        if m * puiss >= brut:
            pas = m * puiss
            return pas * n, pas
    return 10 * puiss * n, 10 * puiss


def _fmt_axe(v: float) -> str:
    return nombre(v, 0) if float(v).is_integer() else nombre(v, 2).rstrip("0").rstrip(",")


def barres_groupees(groupes: list[str], series: list[tuple[str, str, list[float]]],
                    largeur=380, hauteur=150) -> str:
    """series : [(nom, couleur, valeurs en M CDF), ...]"""
    gauche, bas, haut = 30, 18, 12
    maxi = max(max(v) for _, _, v in series)
    axe_max, pas = _echelle(maxi)
    dec = 2 if axe_max <= 10 else 1
    zone_h = hauteur - bas - haut
    zone_w = largeur - gauche - 6
    y = lambda v: haut + zone_h * (1 - v / axe_max)  # noqa: E731
    out = [f'<svg viewBox="0 0 {largeur} {hauteur}" xmlns="http://www.w3.org/2000/svg" class="graph">']
    k = 0.0
    while k <= axe_max + 1e-9:
        yy = y(k)
        out.append(f'<line x1="{gauche}" x2="{largeur-6}" y1="{yy:.1f}" y2="{yy:.1f}" stroke="{GRILLE}" stroke-width="0.6"/>')
        out.append(f'<text x="{gauche-5}" y="{yy+2.5:.1f}" text-anchor="end" font-size="6.5" fill="{TEXTE}">{_fmt_axe(k)}</text>')
        k += pas
    gw = zone_w / len(groupes)
    bw = min(16, gw * 0.7 / len(series))
    for i, g in enumerate(groupes):
        x0 = gauche + i * gw + (gw - bw * len(series) - 2 * (len(series) - 1)) / 2
        for j, (_, couleur, vals) in enumerate(series):
            v = vals[i]
            x = x0 + j * (bw + 2)
            out.append(f'<rect x="{x:.1f}" y="{y(v):.1f}" width="{bw:.1f}" height="{y(0)-y(v):.1f}" fill="{couleur}"/>')
            out.append(f'<text x="{x+bw/2:.1f}" y="{y(v)-2.5:.1f}" text-anchor="middle" font-size="6" font-weight="600" fill="#22302a">{nombre(v, dec)}</text>')
        out.append(f'<text x="{gauche + i*gw + gw/2:.1f}" y="{hauteur-5}" text-anchor="middle" font-size="7" fill="{TEXTE}">{g}</text>')
    out.append("</svg>")
    return "".join(out)


def barres_mensuelles(valeurs: list[float], largeur=380, hauteur=150) -> str:
    gauche, bas, haut = 30, 18, 12
    axe_max, pas = _echelle(max(valeurs) if valeurs else 1)
    dec = 2 if axe_max <= 10 else 1
    zone_h = hauteur - bas - haut
    zone_w = largeur - gauche - 6
    y = lambda v: haut + zone_h * (1 - v / axe_max)  # noqa: E731
    out = [f'<svg viewBox="0 0 {largeur} {hauteur}" xmlns="http://www.w3.org/2000/svg" class="graph">']
    k = 0.0
    while k <= axe_max + 1e-9:
        yy = y(k)
        out.append(f'<line x1="{gauche}" x2="{largeur-6}" y1="{yy:.1f}" y2="{yy:.1f}" stroke="{GRILLE}" stroke-width="0.6"/>')
        out.append(f'<text x="{gauche-5}" y="{yy+2.5:.1f}" text-anchor="end" font-size="6.5" fill="{TEXTE}">{_fmt_axe(k)}</text>')
        k += pas
    cw = zone_w / 12
    bw = cw * 0.62
    for i, v in enumerate(valeurs):
        x = gauche + i * cw + (cw - bw) / 2
        if v:
            out.append(f'<rect x="{x:.1f}" y="{y(v):.1f}" width="{bw:.1f}" height="{y(0)-y(v):.1f}" fill="{VERT}"/>')
            out.append(f'<text x="{x+bw/2:.1f}" y="{y(v)-2.5:.1f}" text-anchor="middle" font-size="6" font-weight="600" fill="#22302a">{nombre(v, dec)}</text>')
        out.append(f'<text x="{gauche + i*cw + cw/2:.1f}" y="{hauteur-5}" text-anchor="middle" font-size="6.5" fill="{TEXTE}">{MOIS_COURTS[i]}</text>')
    out.append("</svg>")
    return "".join(out)


def qr_svg(texte: str) -> str | None:
    """QR code SVG si la bibliothèque `qrcode` est installée, sinon None."""
    try:
        import qrcode
    except ImportError:
        return None
    qr = qrcode.QRCode(border=1, error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(texte)
    qr.make(fit=True)
    m = qr.get_matrix()
    n = len(m)
    rects = "".join(f'<rect x="{x}" y="{y}" width="1" height="1"/>'
                    for y, ligne in enumerate(m) for x, v in enumerate(ligne) if v)
    return (f'<svg viewBox="0 0 {n} {n}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" class="qr">'
            f'<rect width="{n}" height="{n}" fill="#fff"/><g fill="#13281f">{rects}</g></svg>')
