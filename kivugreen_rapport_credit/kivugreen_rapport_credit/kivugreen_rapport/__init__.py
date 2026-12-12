"""Générateur de dossiers de crédit HewAgri Kivugreen (membre et coopérative).

Utilisation depuis le code de la plateforme :

    from kivugreen_rapport import analyser, resume, pdf
    a = analyser(donnees)          # calculs + score + recommandation
    resume(a)                      # dictionnaire JSON (API / tableau de bord banque)
    pdf(donnees, "dossier.pdf")    # rapport PDF de 4 pages
"""
from .analyse import DonneesInvalides, analyser, verifier_empreinte
from .rendu import html, pdf

__all__ = ["analyser", "resume", "html", "pdf", "verifier_empreinte", "DonneesInvalides"]


def resume(a: dict) -> dict:
    """Synthèse sérialisable en JSON d'une analyse, pour une API ou un tableau de bord."""
    return {
        "reference": a["donnees"]["reference"],
        "type": a["type"],
        "score": a["score"]["total"],
        "classe": a["score"]["classe"],
        "modele": a["score"]["version"],
        "confiance_pct": a["confiance_pct"],
        "criteres": [{"cle": c.cle, "nom": c.nom, "points": c.points, "poids": c.poids,
                      "commentaire": c.commentaire} for c in a["score"]["criteres"]],
        "montant_demande_cdf": a["demande"]["montant_cdf"],
        "service_total_cdf": a["demande"]["service"],
        "ventes_cdf": a["totaux"]["ventes"],
        "marge_nette_cdf": a["totaux"]["marge"],
        "marge_nette_pct": round(a["totaux"]["marge_pct"], 1),
        "ventes_verifiees_pct": a["totaux"]["verifiees_pct"],
        "flux_disponible_cdf": a["capacite"]["flux"],
        "capacite_remboursement": a["capacite"]["ratio"],
        "montant_max_soutenable_cdf": a["capacite"]["montant_max"],
        "couverture_garanties_pct": round(a["garanties"]["couverture_pct"], 1),
        "points_forts": [p.replace("<b>", "").replace("</b>", "").replace(" ", " ") for p in a["points_forts"]],
        "vigilance": [v.replace(" ", " ") for v in a["vigilance"]],
        "recommandation": {k: v.replace(" ", " ") for k, v in a["recommandation"].items()},
        "donnees_manquantes": a["manquantes"],
        "empreinte": a["empreinte"],
    }
