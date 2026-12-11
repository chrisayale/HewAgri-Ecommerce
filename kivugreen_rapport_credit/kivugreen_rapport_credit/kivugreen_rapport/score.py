"""Modèle de score de crédit HewAgri Kivugreen — version 1.0 (indicatif).

Six critères pondérés, total sur 100 :

    Comportement de remboursement  30
    Ratios financiers              25
    Production agricole            15
    Coopérative (et gouvernance)   10
    Garanties                      10
    KYC et documents               10

Chaque barème est une table explicite ci-dessous : un analyste de la banque
peut lire exactement pourquoi un dossier obtient ses points. Les points d'un
critère sont plafonnés à son poids.

Classes : A >= 80, B >= 65, C >= 50, D >= 35, E < 35.
"""
from __future__ import annotations

from dataclasses import dataclass

VERSION = "V1.0"

POIDS = {
    "remboursement": 30,
    "ratios": 25,
    "production": 15,
    "cooperative": 10,
    "garanties": 10,
    "kyc": 10,
}

CLASSES = [(80, "A"), (65, "B"), (50, "C"), (35, "D"), (0, "E")]

# --- Barèmes -------------------------------------------------------------

REMB_BASE = 8
REMB_NB_CREDITS = {0: 0, 1: 8, 2: 12}          # 3 et plus : 16
REMB_NB_CREDITS_MAX = 16
REMB_RETARD = [(0, 4), (30, 2), (90, -4)]       # > 90 j : -10
REMB_RETARD_GRAVE = -10
REMB_DEFAUT = -15                               # crédit non soldé en défaut
REMB_ENGAGEMENTS_A_JOUR = 2                     # membre : tontine, etc.
REMB_TAUX_INTERNE = [(95, 6), (90, 4), (80, 2)] # coopérative

RATIO_CAPACITE = [(2.0, 15), (1.75, 13), (1.5, 12), (1.25, 10), (1.0, 5)]
RATIO_MARGE = [(55, 6), (40, 4), (25, 2)]
RATIO_JUSTIF_COMPLETS = 4                       # justificatifs / comptes audités
RATIO_COMPTA_TENUE = 2                          # coopérative : tenue, non auditée

PROD_SAISONS = {1: 2, 2: 4, 3: 6}
PROD_VERIFIEES = [(80, 4), (70, 3), (50, 2), (1, 1)]
PROD_RENDEMENT_VS_COOP = [(30, 5), (20, 4), (10, 3), (0, 2)]   # membre
PROD_PERTES = [(5, 5), (8, 3), (12, 2)]                          # coopérative

COOP_ANCIENNETE = [(5, 4), (3, 3), (1, 2)]
COOP_COTISATIONS = 2
COOP_ASSIDUITE = 2          # >= 75 % des assemblées
COOP_RESPONSABILITE = 2     # membre du comité
GOUV_AG_RECENTE = 2         # AG tenue dans les 12 derniers mois
GOUV_COMITE = 2
GOUV_AUDIT = 2

GAR_COUVERTURE = [(100, 8), (75, 7), (50, 6), (25, 4), (0.01, 2)]
GAR_SURETE_COMPLEMENTAIRE = 2   # titre foncier écrit (membre) / assurance (coop.)

KYC_MEMBRE = {"identite_verifiee": 4, "photo_verifiee": 2,
              "consentement": 1, "attestation_fonciere": 3}
KYC_COOP = {"agrement_verifie": 4, "statuts": 2, "pv_assemblee": 2,
            "liste_membres": 1, "consentement": 1}


def palier(valeur: float, table: list[tuple[float, int]], defaut: int = 0) -> int:
    """Premier palier atteint (table triée par seuil décroissant)."""
    for seuil, pts in table:
        if valeur >= seuil:
            return pts
    return defaut


def palier_inverse(valeur: float, table: list[tuple[float, int]], defaut: int = 0) -> int:
    """Pour les indicateurs où plus petit = mieux (retards, pertes)."""
    for seuil, pts in table:
        if valeur <= seuil:
            return pts
    return defaut


def classe(score: int) -> str:
    for seuil, c in CLASSES:
        if score >= seuil:
            return c
    return "E"


@dataclass
class Critere:
    cle: str
    nom: str
    points: int
    commentaire: str

    @property
    def poids(self) -> int:
        return POIDS[self.cle]

    @property
    def ratio(self) -> float:
        return self.points / self.poids


def _borne(cle: str, pts: float) -> int:
    return int(max(0, min(POIDS[cle], round(pts))))


# --- Critères communs ---------------------------------------------------

def _remboursement_base(credits: list[dict]) -> tuple[int, int]:
    soldes = [c for c in credits if c.get("statut") == "solde"]
    n = len(soldes)
    pts = REMB_BASE + (REMB_NB_CREDITS.get(n, REMB_NB_CREDITS_MAX))
    retard = max((c.get("retard_max_jours", 0) for c in credits), default=0)
    if credits:
        pts += palier_inverse(retard, REMB_RETARD, REMB_RETARD_GRAVE)
    if any(c.get("statut") == "defaut" for c in credits):
        pts += REMB_DEFAUT
    return pts, retard


def _ratios(capacite: float, marge_pct: float, justif_pts: int) -> int:
    return palier(capacite, RATIO_CAPACITE) + palier(marge_pct, RATIO_MARGE) + justif_pts


def _garanties(couverture_pct: float, surete: bool) -> int:
    return palier(couverture_pct, GAR_COUVERTURE) + (GAR_SURETE_COMPLEMENTAIRE if surete else 0)


# --- Score membre -------------------------------------------------------

def score_membre(a: dict) -> list[Critere]:
    """`a` est le dictionnaire d'analyse produit par analyse.analyser()."""
    d, p = a["donnees"], a["pieces"]
    credits = d.get("credits_anterieurs", [])
    out: list[Critere] = []

    pts, retard = _remboursement_base(credits)
    if a["engagements_a_jour"]:
        pts += REMB_ENGAGEMENTS_A_JOUR
    soldes = [c for c in credits if c.get("statut") == "solde"]
    if not credits:
        com = "Aucun crédit antérieur : historique à construire"
    elif len(soldes) == 1:
        com = f"Crédit {soldes[0]['annee']} soldé " + ("sans retard" if retard == 0 else f"(retard max. {retard} j)") + ", historique court"
    else:
        com = f"{len(soldes)} crédits soldés, retard max. {retard} j"
    out.append(Critere("remboursement", "Comportement de remboursement", _borne("remboursement", pts), com))

    justif = RATIO_JUSTIF_COMPLETS if p.get("justificatifs_depenses") else 0
    pts = _ratios(a["capacite"]["ratio"], a["totaux"]["marge_pct"], justif)
    com = f"Capacité {a['f']['ratio']}" + ("" if justif else ", dépenses sans justificatifs")
    out.append(Critere("ratios", "Ratios financiers", _borne("ratios", pts), com))

    vs = [s["rendement_vs_coop_pct"] for s in a["saisons"] if s.get("rendement_vs_coop_pct") is not None]
    moy = sum(vs) / len(vs) if vs else 0
    pts = (PROD_SAISONS.get(a["nb_saisons_actives"], 6) + palier(a["totaux"]["verifiees_pct"], PROD_VERIFIEES)
           + palier(moy, PROD_RENDEMENT_VS_COOP))
    com = (f"Rendements de {min(vs):+.0f} % à {max(vs):+.0f} % vs coopérative" if vs
           else f"{a['nb_saisons_actives']} saison(s) active(s)")
    out.append(Critere("production", "Production agricole", _borne("production", pts), com))

    vc = d.get("vie_cooperative", {})
    ans = a["anciennete_membre_ans"]
    pts = palier(ans, COOP_ANCIENNETE)
    if vc.get("cotisations_a_jour"):
        pts += COOP_COTISATIONS
    tot = vc.get("assemblees_total") or 0
    if tot and vc.get("assemblees_presentes", 0) / tot >= 0.75:
        pts += COOP_ASSIDUITE
    if vc.get("membre_du_comite"):
        pts += COOP_RESPONSABILITE
    com = f"Membre depuis {int(ans)} ans" + (", cotisations à jour" if vc.get("cotisations_a_jour") else ", cotisations en retard")
    out.append(Critere("cooperative", "Coopérative", _borne("cooperative", pts), com))

    surete = bool(p.get("attestation_fonciere"))
    pts = _garanties(a["garanties"]["couverture_pct"], surete)
    com = f"Couverture {a['f']['couverture']}" + ("" if surete else ", pas de titre foncier écrit")
    out.append(Critere("garanties", "Garanties", _borne("garanties", pts), com))

    pts = sum(v for k, v in KYC_MEMBRE.items() if p.get(k))
    morceaux = []
    if p.get("identite_verifiee") and p.get("photo_verifiee"):
        morceaux.append("Identité et photo vérifiées")
    elif p.get("identite_verifiee"):
        morceaux.append("Identité vérifiée, photo manquante")
    else:
        morceaux.append("Identité non vérifiée")
    if not p.get("attestation_fonciere"):
        morceaux.append("foncier non écrit")
    out.append(Critere("kyc", "KYC et documents", _borne("kyc", pts), ", ".join(morceaux)))
    return out


# --- Score coopérative --------------------------------------------------

def score_cooperative(a: dict) -> list[Critere]:
    d, p = a["donnees"], a["pieces"]
    credits = d.get("credits_anterieurs", [])
    coop = d["cooperative"]
    out: list[Critere] = []

    pts, retard = _remboursement_base(credits)
    taux = coop.get("taux_remboursement_interne_pct")
    if taux is not None:
        pts += palier(taux, REMB_TAUX_INTERNE)
    plus30 = sum(1 for c in credits if c.get("retard_max_jours", 0) > 30)
    com = (f"{a['f']['taux_interne']} remboursé en interne, " if taux is not None else "") + f"{plus30} retard > 30 j"
    out.append(Critere("remboursement", "Comportement de remboursement", _borne("remboursement", pts), com))

    if p.get("etats_financiers_audites"):
        justif = RATIO_JUSTIF_COMPLETS
    elif coop.get("comptabilite_tenue"):
        justif = RATIO_COMPTA_TENUE
    else:
        justif = 0
    pts = _ratios(a["capacite"]["ratio"], a["totaux"]["marge_pct"], justif)
    com = f"Capacité {a['f']['ratio']}, marge nette {a['f']['marge_pct']}"
    out.append(Critere("ratios", "Ratios financiers", _borne("ratios", pts), com))

    pertes = [s["pertes_pct"] for s in a["saisons"] if s.get("pertes_pct") is not None]
    moy = sum(pertes) / len(pertes) if pertes else 100
    pts = (PROD_SAISONS.get(a["nb_saisons_actives"], 6) + palier(a["totaux"]["verifiees_pct"], PROD_VERIFIEES)
           + palier_inverse(moy, PROD_PERTES))
    com = f"{a['nb_saisons_actives']} saisons actives" + (f", pertes de {min(pertes):.0f} à {max(pertes):.0f} %" if pertes else "")
    out.append(Critere("production", "Production agricole", _borne("production", pts), com))

    ans = a["anciennete_coop_ans"]
    pts = palier(ans, COOP_ANCIENNETE)
    if a["ag_recente"]:
        pts += GOUV_AG_RECENTE
    if coop.get("comite_membres", 0) >= 3:
        pts += GOUV_COMITE
    if p.get("etats_financiers_audites"):
        pts += GOUV_AUDIT
    com = f"{int(ans)} ans d’activité, " + ("comptes audités" if p.get("etats_financiers_audites") else "comptes non audités")
    out.append(Critere("cooperative", "Coopérative et gouvernance", _borne("cooperative", pts), com))

    surete = bool(p.get("assurance_recolte"))
    pts = _garanties(a["garanties"]["couverture_pct"], surete)
    com = f"Couverture {a['f']['couverture']}" + (", assurance récolte" if surete else ", pas d’assurance récolte")
    out.append(Critere("garanties", "Garanties", _borne("garanties", pts), com))

    pts = sum(v for k, v in KYC_COOP.items() if p.get(k))
    nb = len(d.get("pieces_jointes", []))
    com = ("Formelle vérifiée" if p.get("agrement_verifie") else "Agrément non vérifié") + f", {nb} pièces jointes"
    out.append(Critere("kyc", "KYC et documents", _borne("kyc", pts), com))
    return out
