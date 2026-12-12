"""Analyse d'un dossier : calculs financiers, score, complétude, points forts,
points de vigilance et recommandation indicative.

Entrée : le dictionnaire JSON du dossier (voir exemples/). Sortie : un
dictionnaire « analyse » utilisé par les gabarits et utilisable seul
(API, tableau de bord de la banque, export).
"""
from __future__ import annotations

import hashlib
import json
import math
from datetime import date

from . import formats as F
from . import score as S

SEUIL_CAPACITE = 1.25


class DonneesInvalides(ValueError):
    """Dossier JSON incomplet ou mal formé.

    Levée par `_valider()` avec un message explicite (champ manquant et son
    chemin) plutôt que de laisser remonter un KeyError brut depuis le milieu
    des calculs - utile quand les données viennent d'un mapping automatique
    depuis la base de la plateforme plutôt que d'un fichier d'exemple relu
    à la main.
    """

# Liste de contrôle des données : clé -> (poids, libellé si manquante).
# Les poids d'un type totalisent 100 : la « confiance » du score est la somme
# des poids des données disponibles.
CHECKLIST = {
    "membre": {
        "identite_verifiee": (15, "Pièce d’identité vérifiée par la coopérative."),
        "photo_verifiee": (5, "Photo d’identité vérifiée."),
        "consentement": (10, "Consentement signé au partage du dossier."),
        "parcelles_gps": (10, "Géolocalisation des parcelles."),
        "releves_ventes": (15, "Relevés de ventes des 3 dernières saisons."),
        "attestation_cooperative": (10, "Attestation de la coopérative."),
        "historique_credit": (10, "Historique de crédit."),
        "budget_menage": (3, "Budget du ménage déclaré."),
        "releves_mobile_money": (8, "Relevés mobile money des 6 derniers mois."),
        "justificatifs_depenses": (8, "Justificatifs de dépenses (factures de semences et d’engrais)."),
        "attestation_fonciere": (6, "Attestation foncière écrite délivrée par l’autorité coutumière."),
    },
    "cooperative": {
        "agrement_verifie": (15, "Agrément vérifié."),
        "statuts": (8, "Statuts de la coopérative."),
        "pv_assemblee": (8, "Procès-verbal de la dernière assemblée générale."),
        "liste_membres": (8, "Liste des membres."),
        "attestation_epargne": (8, "Attestation d’épargne bloquée."),
        "inspection_stock": (8, "Rapport d’inspection du stock."),
        "releves_ventes": (15, "Relevés de ventes des 3 dernières saisons."),
        "historique_credit": (10, "Historique de crédit."),
        "consentement": (6, "Autorisation de partage du dossier (PV du comité)."),
        "etats_financiers_audites": (4, "États financiers audités ou visés par un comptable agréé."),
        "assurance_recolte": (4, "Attestation d’assurance récolte."),
        "contrats_acheteurs": (3, "Contrats d’achat écrits avec les 3 principaux acheteurs."),
        "releves_mobile_money": (3, "Relevés mobile money de la coopérative sur 6 mois."),
    },
}

CHARGES_LIBELLES = {
    "semences": "Semences",
    "engrais": "Engrais",
    "main_oeuvre": "Main-d’œuvre",
    "transport": "Transport",
    "autres": "Autres (phyto, location)",
}


def _annees_entre(debut: date, fin: date) -> float:
    return (fin - debut).days / 365.25


def _date_mois(v: str) -> date:
    s = str(v)
    return date(int(s[:4]), int(s[5:7]), int(s[8:10]) if len(s) >= 10 else 1)


def empreinte(donnees: dict) -> str:
    """Référence de vérification : empreinte SHA-256 des données du dossier.
    Toute modification des chiffres après émission change cette référence."""
    brut = json.dumps(donnees, sort_keys=True, ensure_ascii=False).encode()
    h = hashlib.sha256(brut).hexdigest().upper()
    return "-".join(h[i:i + 4] for i in range(0, 16, 4))


def verifier_empreinte(donnees: dict, empreinte_attendue: str) -> bool:
    """Recalcule l'empreinte d'un dossier et la compare à celle imprimée sur
    le PDF/JSON déjà émis (ex. lors d'un contrôle par la banque ou avant
    décaissement) : False si les chiffres ont été modifiés depuis l'émission."""
    return empreinte(donnees) == empreinte_attendue


def _valider(donnees: dict) -> None:
    """Vérifie la présence des champs obligatoires avant tout calcul.
    Lève DonneesInvalides avec un message précis (plutôt qu'un KeyError
    générique au milieu de analyser()) si un champ attendu manque."""
    t = donnees.get("type")
    if t not in ("membre", "cooperative"):
        raise DonneesInvalides("Champ 'type' manquant ou invalide : doit valoir 'membre' ou 'cooperative'.")

    for champ in ("reference", "date_emission", "saisons", "demande"):
        if champ not in donnees:
            raise DonneesInvalides(f"Champ obligatoire manquant : '{champ}'.")

    if not isinstance(donnees["saisons"], list) or not donnees["saisons"]:
        raise DonneesInvalides("Le champ 'saisons' doit être une liste non vide.")
    for i, s in enumerate(donnees["saisons"]):
        if s.get("ventes_cdf") is None and ("quantite_vendue_kg" not in s or "prix_moyen_cdf" not in s):
            raise DonneesInvalides(
                f"saisons[{i}] : fournir 'ventes_cdf', ou 'quantite_vendue_kg' + 'prix_moyen_cdf'.")

    dm = donnees["demande"]
    for champ in ("montant_cdf", "echeances"):
        if champ not in dm:
            raise DonneesInvalides(f"Champ obligatoire manquant : 'demande.{champ}'.")
    if not dm["echeances"]:
        raise DonneesInvalides("'demande.echeances' doit contenir au moins une date.")

    bloc, cle_date = ("demandeur", "membre_depuis") if t == "membre" else ("cooperative", "date_creation")
    if bloc not in donnees:
        raise DonneesInvalides(f"Champ obligatoire manquant : '{bloc}'.")
    if cle_date not in donnees[bloc]:
        raise DonneesInvalides(f"Champ obligatoire manquant : '{bloc}.{cle_date}'.")


def analyser(donnees: dict) -> dict:
    _valider(donnees)
    t = donnees["type"]
    if t not in ("membre", "cooperative"):
        raise ValueError("type doit valoir 'membre' ou 'cooperative'")
    taux = float(donnees.get("taux_usd_cdf", 2800))
    emission = F.to_date(donnees["date_emission"])
    pieces = donnees.get("pieces_disponibles", {})
    usd = lambda x: x / taux  # noqa: E731

    # --- Saisons ---------------------------------------------------------
    saisons = []
    for s in donnees["saisons"]:
        s = dict(s)
        ventes = s.get("ventes_cdf")
        if ventes is None:
            ventes = s["quantite_vendue_kg"] * s["prix_moyen_cdf"]
        ch = s.get("charges", {})
        if isinstance(ch, dict):
            charges_total = sum(ch.values())
        else:
            charges_total, ch = ch, {}
        if s.get("charges_cdf") is not None:
            charges_total = s["charges_cdf"]
        marge = ventes - charges_total
        s.update(ventes=ventes, charges_detail=ch, charges_total=charges_total, marge=marge,
                 marge_pct=100 * marge / ventes if ventes else 0)
        if s.get("superficie_ha") and s.get("production_kg") and s.get("rendement_t_ha") is None:
            s["rendement_t_ha"] = s["production_kg"] / 1000 / s["superficie_ha"]
        saisons.append(s)

    tv = sum(s["ventes"] for s in saisons)
    tc = sum(s["charges_total"] for s in saisons)
    tm = tv - tc
    verif_cdf = sum(s["ventes"] * s.get("ventes_verifiees_pct", 0) / 100 for s in saisons)
    totaux = {
        "ventes": tv, "charges": tc, "marge": tm,
        "marge_pct": 100 * tm / tv if tv else 0,
        # arrondi à l'inférieur : on n'arrondit jamais en faveur du demandeur
        "verifiees_pct": math.floor(100 * verif_cdf / tv) if tv else 0,
        "production_kg": sum(s.get("production_kg") or 0 for s in saisons) or None,
        "quantite_vendue_kg": sum(s.get("quantite_vendue_kg") or 0 for s in saisons) or None,
        "volume_t": sum(s.get("volume_vendu_t") or 0 for s in saisons) or None,
        "charges_detail": {k: sum(s["charges_detail"].get(k, 0) for s in saisons)
                           for k in CHARGES_LIBELLES if any(k in s["charges_detail"] for s in saisons)},
    }
    nb_saisons_actives = sum(1 for s in saisons if s["ventes"] > 0)

    # --- Demande ---------------------------------------------------------
    dm = dict(donnees["demande"])
    montant = dm["montant_cdf"]
    cout = dm.get("taux_cout_total", 0.20)
    service = round(montant * (1 + cout))
    nb_ech = len(dm["echeances"])
    dm.update(service=service, cout_pct=100 * cout, echeance=service / nb_ech, nb_echeances=nb_ech)

    # --- Capacité de remboursement --------------------------------------
    lignes = [{"libelle": "Marge nette des 3 saisons" if nb_saisons_actives == 3
               else f"Marge nette des {nb_saisons_actives} saisons", "montant": tm, "sens": ""}]
    flux = tm
    for l in donnees.get("capacite", {}).get("lignes", []):
        annuel = l.get("annuel_cdf", (l.get("mensuel_cdf") or 0) * 12)
        lib = l["libelle"]
        if l.get("mensuel_cdf"):
            lib += f" ({l.get('precision') + ', ' if l.get('precision') else ''}{F.cdf(l['mensuel_cdf'])} CDF/mois)"
        elif l.get("precision"):
            lib += f" ({l['precision']})"
        signe = 1 if l["sens"] == "+" else -1
        flux += signe * annuel
        lignes.append({"libelle": lib, "montant": signe * annuel, "sens": l["sens"]})
    cap_ratio = flux / service if service else 0
    reste = flux - service
    montant_max = max(0, math.floor(flux / SEUIL_CAPACITE / (1 + cout) / 10000) * 10000)
    capacite = {"lignes": lignes, "flux": flux, "service": service, "ratio": round(cap_ratio, 2),
                "reste": reste, "seuil": SEUIL_CAPACITE, "montant_max": montant_max}

    # --- Garanties -------------------------------------------------------
    gar = []
    for g in donnees.get("garanties", []):
        g = dict(g)
        if g.get("pourcentage_credit") is not None:
            g["valeur_cdf"] = round(montant * g["pourcentage_credit"])
        gar.append(g)
    total_gar = sum(g.get("valeur_cdf") or 0 for g in gar)
    garanties = {"lignes": gar, "total": total_gar,
                 "couverture_pct": 100 * total_gar / montant if montant else 0}

    # --- Divers ----------------------------------------------------------
    engagements = donnees.get("engagements", [])
    engagements_a_jour = all(e.get("a_jour", True) for e in engagements)

    a = {
        "type": t, "donnees": donnees, "pieces": pieces, "taux": taux, "emission": emission,
        "saisons": saisons, "totaux": totaux, "nb_saisons_actives": nb_saisons_actives,
        "demande": dm, "capacite": capacite, "garanties": garanties,
        "engagements_a_jour": engagements_a_jour,
    }
    if t == "membre":
        a["anciennete_membre_ans"] = _annees_entre(_date_mois(donnees["demandeur"]["membre_depuis"]), emission)
    else:
        coop = donnees["cooperative"]
        a["anciennete_coop_ans"] = _annees_entre(F.to_date(coop["date_creation"]), emission)
        ag = coop.get("derniere_assemblee")
        a["ag_recente"] = bool(ag) and (emission - F.to_date(ag)).days <= 365

    # textes formatés réutilisés par le score et les gabarits
    a["f"] = {
        "ratio": F.ratio(capacite["ratio"]),
        "marge_pct": F.pct(totaux["marge_pct"], 1),
        "couverture": F.pct(garanties["couverture_pct"]),
        "taux_interne": F.pct(donnees.get("cooperative", {}).get("taux_remboursement_interne_pct")),
    }

    # --- Score -----------------------------------------------------------
    criteres = S.score_membre(a) if t == "membre" else S.score_cooperative(a)
    total = sum(c.points for c in criteres)
    a["score"] = {"criteres": criteres, "total": total, "classe": S.classe(total), "version": S.VERSION}

    # --- Complétude / données manquantes --------------------------------
    cl = CHECKLIST[t]
    a["confiance_pct"] = sum(p for k, (p, _) in cl.items() if pieces.get(k))
    a["manquantes"] = [lib for k, (p, lib) in sorted(cl.items(), key=lambda kv: -kv[1][0])
                       if not pieces.get(k)]

    # --- Calendrier ------------------------------------------------------
    mensuel = donnees.get("ventes_mensuelles_cdf") or [0] * 12
    a["ventes_mensuelles"] = mensuel
    a["mois_tendus"] = [i for i, v in enumerate(mensuel) if not v]

    a["points_forts"] = _points_forts(a)
    a["vigilance"] = _vigilance(a)
    a["risques"] = _risques(a)
    a["recommandation"] = _recommandation(a)
    a["empreinte"] = empreinte(donnees)
    return a


# --- Lecture rapide -----------------------------------------------------

def _points_forts(a: dict) -> list[str]:
    d, t = a["donnees"], a["totaux"]
    out = []
    if a["type"] == "cooperative":
        c = d["cooperative"]
        femmes = 100 * c["femmes"] / c["membres_actifs"] if c.get("membres_actifs") else 0
        statut = "formelle vérifiée" if a["pieces"].get("agrement_verifie") else "non encore vérifiée"
        out.append(f"Coopérative {statut}, <b>{int(a['anciennete_coop_ans'])} ans</b> d’activité, "
                   f"{c['membres_actifs']} membres dont {F.pct(femmes)} de femmes.")
        out.append(f"Activité récurrente sur les {a['nb_saisons_actives']} saisons : "
                   f"<b>{F.nombre(t['ventes'] / 1e6, 1)}{F.NBSP}M CDF</b> de ventes, marge nette <b>{F.pct(t['marge_pct'], 1)}</b>.")
    else:
        out.append(f"Activité agricole régulière sur les {a['nb_saisons_actives']} saisons : "
                   f"<b>{F.cdf(t['ventes'])} CDF</b> de ventes, marge nette <b>{F.pct(t['marge_pct'])}</b>.")
        vs = [s["rendement_vs_coop_pct"] for s in a["saisons"] if s.get("rendement_vs_coop_pct") is not None]
        if vs and min(vs) > 0:
            out.append(f"Rendements supérieurs de <b>{F.pct(min(vs))} à {F.pct(max(vs))}</b> à la moyenne de la coopérative.")
        elif vs:
            out.append(f"Rendements de {F.signe_pct(min(vs))} à {F.signe_pct(max(vs))} par rapport à la moyenne de la coopérative.")

    credits = d.get("credits_anterieurs", [])
    soldes = [c for c in credits if c.get("statut") == "solde"]
    retard = max((c.get("retard_max_jours", 0) for c in credits), default=0)
    if a["type"] == "membre":
        morceaux = []
        if len(soldes) == 1 and retard == 0:
            morceaux.append(f"Crédit {soldes[0]['annee']} <b>soldé sans retard</b>")
        elif soldes:
            morceaux.append(f"{len(soldes)} crédits soldés, retard maximal de {retard} jours")
        caution = next((g for g in a["garanties"]["lignes"] if g.get("pourcentage_credit")), None)
        if caution:
            morceaux.append(f"caution de la coopérative à {F.pct(100 * caution['pourcentage_credit'])} du montant demandé")
        if morceaux:
            out.append(" ; ".join(morceaux) + ".")
    elif soldes:
        txt = f"{len(soldes)} crédits précédents soldés, retard maximal de {retard} jours"
        ti = d["cooperative"].get("taux_remboursement_interne_pct")
        if ti is not None:
            txt += f" ; remboursement interne {F.pct(ti)}"
        out.append(txt + ".")
    return out


def _vigilance(a: dict) -> list[str]:
    d, p, cap = a["donnees"], a["pieces"], a["capacite"]["ratio"]
    out = []
    if cap < 1.0:
        out.append(f"flux disponible insuffisant pour le service du crédit ({F.ratio(cap)})")
    elif cap < SEUIL_CAPACITE:
        out.append(f"capacité de remboursement sous le seuil ({F.ratio(cap)})")
    elif cap < 1.5:
        out.append(f"capacité de remboursement juste suffisante ({F.ratio(cap)})")
    conc = d.get("tresorerie", {}).get("concentration_acheteurs_pct")
    if conc is not None and conc > 50:
        out.append(f"3 acheteurs = {F.pct(conc)} des ventes")
    if a["type"] == "cooperative":
        if not p.get("assurance_recolte"):
            out.append("pas d’assurance récolte")
        if not p.get("etats_financiers_audites"):
            out.append("comptes non audités")
    elif not p.get("justificatifs_depenses"):
        out.append("dépenses sans justificatifs")
    if a["totaux"]["verifiees_pct"] < 75:
        out.append(f"{F.pct(100 - a['totaux']['verifiees_pct'])} des ventes non vérifiées")
    retard = max((c.get("retard_max_jours", 0) for c in d.get("credits_anterieurs", [])), default=0)
    if retard > 30:
        out.append(f"retard de {retard} jours sur un crédit antérieur")
    if not a["engagements_a_jour"]:
        out.append("engagements en cours non à jour")
    return out


def _risques(a: dict) -> list[dict]:
    risques = list(a["donnees"].get("risques", []))
    cap = a["capacite"]["ratio"]
    if cap < 1.5 and not any("capacité" in r["risque"].lower() for r in risques):
        niveau = "Élevé" if cap < SEUIL_CAPACITE else "Moyen"
        risques.insert(2 if len(risques) >= 2 else len(risques), {
            "risque": "Capacité de remboursement serrée", "niveau": niveau,
            "mesure": "Échéances placées après les récoltes, suivi à chaque saison"})
    return risques


def _recommandation(a: dict) -> dict:
    sc, cap, p = a["score"]["total"], a["capacite"]["ratio"], a["pieces"]
    mm = a["capacite"]["montant_max"]
    if cap < 1.0 or sc < 50:
        return {"niveau": "defavorable",
                "texte": "dossier non recommandé en l’état ; flux disponible ou historique insuffisants "
                         f"(montant soutenable estimé : {F.cdf(mm)} CDF)."}
    if cap < SEUIL_CAPACITE or sc < 65:
        return {"niveau": "a_renforcer",
                "texte": f"dossier à renforcer ; financement envisageable pour un montant ramené à "
                         f"{F.cdf(mm)} CDF au plus (capacité ≥ {F.ratio(SEUIL_CAPACITE)}), "
                         "après complément des pièces manquantes."}
    if sc >= 80 and cap >= 1.5:
        conditions = []
        if a["type"] == "cooperative":
            if not p.get("assurance_recolte"):
                conditions.append("assurance récolte")
            if not p.get("etats_financiers_audites"):
                conditions.append("audit simplifié des comptes")
        else:
            if not p.get("justificatifs_depenses"):
                conditions.append("justificatifs des achats d’intrants")
        txt = "dossier éligible, financement recommandé"
        txt += f" sous conditions ({', '.join(conditions)})." if conditions else "."
        return {"niveau": "favorable", "texte": txt}
    txt = "dossier recevable, financement possible"
    if any(g.get("pourcentage_credit") for g in a["garanties"]["lignes"]):
        txt += " avec la caution de la coopérative"
    txt += " et un suivi à chaque saison."
    return {"niveau": "favorable_suivi", "texte": txt}
