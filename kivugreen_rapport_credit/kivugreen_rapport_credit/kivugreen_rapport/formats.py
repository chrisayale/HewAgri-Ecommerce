"""Mise en forme des nombres, montants et dates à la française."""
from __future__ import annotations

from datetime import date, datetime

NBSP = " "

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre"]
MOIS_COURTS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août",
               "Sep", "Oct", "Nov", "Déc"]


def nombre(x: float | int | None, dec: int = 0) -> str:
    """1234567.8 -> '1 234 568' (dec=0) ou '1 234 567,8' (dec=1)."""
    if x is None:
        return "—"
    neg = x < 0
    s = f"{abs(x):,.{dec}f}".replace(",", NBSP).replace(".", ",")
    return ("–" + NBSP if neg else "") + s


def cdf(x) -> str:
    return nombre(x)


def usd(x_cdf, taux: float) -> str:
    if x_cdf is None:
        return "—"
    return nombre(round(x_cdf / taux))


def pct(x: float | None, dec: int = 0) -> str:
    """x en pourcentage déjà multiplié (62.04 -> '62,0 %')."""
    if x is None:
        return "—"
    return f"{nombre(x, dec)}{NBSP}%"


def ratio(x: float | None) -> str:
    if x is None:
        return "—"
    return f"{nombre(x, 2)}{NBSP}×"


def signe_pct(x: float | None) -> str:
    if x is None:
        return "—"
    return ("+" if x > 0 else "") + pct(x)


def _d(v) -> date:
    if isinstance(v, date):
        return v
    return datetime.strptime(str(v)[:10], "%Y-%m-%d").date()


def date_courte(v) -> str:
    return _d(v).strftime("%d/%m/%Y")


def date_jj_mm(v) -> str:
    return _d(v).strftime("%d/%m")


def date_longue(v) -> str:
    d = _d(v)
    return f"{d.day:02d} {MOIS[d.month - 1]} {d.year}"


def mois_annee(v) -> str:
    """'2021-03' -> 'mars 2021'."""
    s = str(v)
    y, m = int(s[:4]), int(s[5:7])
    return f"{MOIS[m - 1]} {y}"


def to_date(v) -> date:
    return _d(v)
