"""Tests : les deux dossiers de référence doivent retrouver exactement leurs chiffres,
et la recommandation doit changer quand la situation se dégrade.

Lancer : python -m pytest tests  (ou python tests/test_analyse.py)
"""
import copy
import json
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

from kivugreen_rapport import DonneesInvalides, analyser, verifier_empreinte  # noqa: E402


def charger(nom):
    return json.loads((RACINE / "exemples" / nom).read_text(encoding="utf-8"))


def points(a):
    return {c.cle: c.points for c in a["score"]["criteres"]}


def test_membre_reference():
    a = analyser(charger("membre_pascaline.json"))
    assert a["totaux"]["ventes"] == 8_430_000
    assert a["totaux"]["marge"] == 5_230_000
    assert round(a["totaux"]["marge_pct"], 1) == 62.0
    assert a["totaux"]["verifiees_pct"] == 72
    assert a["demande"]["service"] == 2_688_000
    assert a["capacite"]["flux"] == 3_430_000
    assert a["capacite"]["ratio"] == 1.28
    assert round(a["garanties"]["couverture_pct"]) == 63
    assert points(a) == {"remboursement": 22, "ratios": 16, "production": 12,
                         "cooperative": 8, "garanties": 6, "kyc": 7}
    assert (a["score"]["total"], a["score"]["classe"], a["confiance_pct"]) == (71, "B", 78)
    assert a["recommandation"]["niveau"] == "favorable_suivi"
    assert len(a["manquantes"]) == 3


def test_cooperative_reference():
    a = analyser(charger("cooperative_wa_mama.json"))
    assert a["totaux"]["ventes"] == 128_800_000
    assert a["totaux"]["marge"] == 75_600_000
    assert a["totaux"]["verifiees_pct"] == 78
    assert a["capacite"]["ratio"] == 1.96
    assert round(a["garanties"]["couverture_pct"]) == 65
    assert points(a) == {"remboursement": 26, "ratios": 21, "production": 11,
                         "cooperative": 8, "garanties": 6, "kyc": 10}
    assert (a["score"]["total"], a["score"]["classe"], a["confiance_pct"]) == (82, "A", 86)
    assert a["recommandation"]["niveau"] == "favorable"
    assert "assurance récolte" in a["recommandation"]["texte"]


def test_montant_trop_eleve_a_renforcer():
    d = charger("membre_pascaline.json")
    d["demande"]["montant_cdf"] = 2_600_000          # capacité ≈ 1,10 (< 1,25)
    a = analyser(d)
    assert a["capacite"]["ratio"] < 1.25
    assert a["recommandation"]["niveau"] == "a_renforcer"
    assert a["capacite"]["montant_max"] <= 2_290_000


def test_defaut_de_paiement_defavorable():
    d = copy.deepcopy(charger("membre_pascaline.json"))
    d["credits_anterieurs"][0].update(statut="defaut", retard_max_jours=120)
    d["demande"]["montant_cdf"] = 4_000_000
    a = analyser(d)
    assert a["recommandation"]["niveau"] == "defavorable"


def test_pieces_ajoutees_ameliorent_le_score():
    d = charger("membre_pascaline.json")
    base = analyser(d)["score"]["total"]
    d["pieces_disponibles"].update(justificatifs_depenses=True, attestation_fonciere=True)
    a = analyser(d)
    assert a["score"]["total"] > base
    assert a["confiance_pct"] == 92


def test_empreinte_change_si_donnees_modifiees():
    d = charger("cooperative_wa_mama.json")
    e1 = analyser(d)["empreinte"]
    d["saisons"][0]["ventes_cdf"] += 1
    assert analyser(d)["empreinte"] != e1


def test_verifier_empreinte_detecte_une_alteration():
    d = charger("membre_pascaline.json")
    e1 = analyser(d)["empreinte"]
    assert verifier_empreinte(d, e1) is True
    d["demande"]["montant_cdf"] += 1  # altération après émission
    assert verifier_empreinte(d, e1) is False


def test_validation_champ_type_manquant():
    d = charger("membre_pascaline.json")
    del d["type"]
    try:
        analyser(d)
        assert False, "DonneesInvalides attendue"
    except DonneesInvalides as e:
        assert "type" in str(e)


def test_validation_champ_demande_manquant():
    d = charger("cooperative_wa_mama.json")
    del d["demande"]
    try:
        analyser(d)
        assert False, "DonneesInvalides attendue"
    except DonneesInvalides as e:
        assert "demande" in str(e)


def test_validation_echeances_vides():
    d = charger("membre_pascaline.json")
    d["demande"]["echeances"] = []
    try:
        analyser(d)
        assert False, "DonneesInvalides attendue"
    except DonneesInvalides as e:
        assert "echeances" in str(e)


def test_validation_date_anciennete_manquante():
    d = charger("cooperative_wa_mama.json")
    del d["cooperative"]["date_creation"]
    try:
        analyser(d)
        assert False, "DonneesInvalides attendue"
    except DonneesInvalides as e:
        assert "date_creation" in str(e)


if __name__ == "__main__":
    for nom, f in list(globals().items()):
        if nom.startswith("test_"):
            f()
            print("ok ", nom)
