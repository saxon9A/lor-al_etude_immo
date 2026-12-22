"""Tests :  python -m pytest -q"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from scripts.importer_inventaire import RACINE, famille, importer, surface_m2  # noqa: E402


def test_familles():
    assert famille("Siège pays / hub DACH") == "Sièges et bureaux"
    assert famille("Usine / R&I (à vérifier)") == "Usines"
    assert famille("Recherche clinique") == "Recherche & Innovation"
    assert famille("Logistique (projet)") == "Logistique"
    assert famille("Boutique (Atelier Cologne)") == "Boutiques, instituts et formation"
    assert famille("Site technique (à vérifier)") == "Autres"


def test_import_complet():
    d = importer(RACINE / "data" / "inventaire.xlsx")
    ids = [s["id"] for s in d["sites"]]
    assert len(ids) == len(set(ids)) and len(ids) > 100
    for s in d["sites"]:
        assert s["pays"] and s["famille"]
        if s["lat"] is not None:
            assert 27 < s["lat"] < 72 and -25 < s["lon"] < 60  # Europe, Canaries et Turquie compris
    assert "score" not in str(d["sites"][0].keys()).lower()


def test_surfaces():
    assert surface_m2("~38 000 m² (Ecowest, à confirmer)") == 38000
    assert surface_m2("~110 000 à 124 000 sq ft (≈ 10 200 à 11 500 m²)") == 10200
    assert surface_m2("Extension de 4 000 m² prévue") is None
    assert surface_m2("dont 4 200 m² (Le Visionnaire, 2023)") is None


def test_nouveaux_onglets():
    d = importer(RACINE / "data" / "inventaire.xlsx")
    ids = {s["id"] for s in d["sites"]}
    assert len(d["historique"]) >= 9 and len(d["marche"]) >= 10
    assert d["liens_bnp"] and all(l["site"] in ids for l in d["liens_bnp"])
