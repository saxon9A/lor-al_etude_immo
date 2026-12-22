"""Convertit l'export .xlsx du tableur « L'Oréal Europe – inventaire des sites » en data/loreal.json, lu par le site.

    python scripts/importer_inventaire.py                      # lit data/inventaire.xlsx
    python scripts/importer_inventaire.py "C:/chemin/export.xlsx"

Pour mettre à jour : dans le tableur, Télécharger -> .xlsx, remplacer data/inventaire.xlsx, relancer ce script.
Aucune donnée n'est ajoutée ici. Trois lectures sont calculées : la famille de site (regroupement du « Type de site »),
la surface en nombre et la nature de l'échéance (publiée, documentée ou durée usuelle). Aucun score.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

import openpyxl

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "data" / "loreal.json"

# Familles de sites : ordre fixe (sert aussi aux couleurs du site)
FAMILLES = ["Sièges et bureaux", "Usines", "Recherche & Innovation", "Logistique", "Boutiques, instituts et formation", "Autres"]


def famille(type_site: str | None) -> str:
    t = (type_site or "").lower()
    if t.startswith("siège") or t.startswith("bureaux"):
        return "Sièges et bureaux"
    if t.startswith("usine"):
        return "Usines"
    if "recherche" in t or t.startswith("r&i"):
        return "Recherche & Innovation"
    if t.startswith("logistique"):
        return "Logistique"
    if any(m in t for m in ("boutique", "institut", "académie", "formation", "thermes")):
        return "Boutiques, instituts et formation"
    return "Autres"


def texte(v):
    if v is None:
        return None
    if isinstance(v, (datetime, date)):
        return v.strftime("%Y-%m-%d")
    s = str(v).strip()
    if s.startswith("'"):
        s = s[1:]
    return s or None


def nombre(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return v
    s = str(v).replace("\u202f", "").replace(" ", "").replace(",", ".").lstrip("'")
    try:
        return float(s) if "." in s else int(s)
    except ValueError:
        return None


def lignes(ws):
    entetes = [texte(c) for c in next(ws.iter_rows(min_row=1, max_row=1, values_only=True))]
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not any(c not in (None, "") for c in r):
            continue
        yield {entetes[i]: r[i] for i in range(len(entetes)) if entetes[i]}


def annee_installation(v):
    m = re.search(r"(19|20)\d{2}", texte(v) or "")
    return int(m.group(0)) if m else None


def surface_m2(v):
    """Premier nombre suivi de « m² » (borne basse d'une fourchette). Ignore les surfaces partielles ou en projet."""
    t = (texte(v) or "").replace("\u202f", " ").replace("\xa0", " ")
    if t.lower().startswith(("dont", "extension", ">")):
        return None
    m = re.search(r"(\d[\d ]*)(?:à \d[\d ]*)?m²", t)
    return int(m.group(1).replace(" ", "")) if m else None


def nature_echeance(bail: dict | None, documente: bool) -> str | None:
    """Publiée : date publiée. Documentée : bail connu, date déduite. Usuelle : durée type du pays appliquée."""
    if not bail or not bail["annee_echeance"]:
        return None
    if bail["fiabilite"] == "Haute":
        return "Publiée"
    return "Documentée" if documente else "Usuelle"


def importer(chemin: Path) -> dict:
    wb = openpyxl.load_workbook(chemin, data_only=True)
    baux = {}
    for b in lignes(wb["Baux"]):
        baux[texte(b["ID"])] = {
            "occupation": texte(b.get("Occupation et propriétaire")),
            "entree": nombre(b.get("Année d'entrée")),
            "echeance_texte": texte(b.get("Échéance (publiée ou estimée)")),
            "options_sortie": texte(b.get("Options de sortie")),
            "repere_moins_3_ans": nombre(b.get("Repère : échéance moins 3 ans")),
            "annee_echeance": nombre(b.get("Année d'échéance")),
            "fiabilite": texte(b.get("Fiabilité de l'information")),
            "methode": texte(b.get("Méthode et faits")),
            "source": texte(b.get("Source")),
            "position": texte(b.get("Position dans le calendrier du bail")),
            "annees_avant": nombre(b.get("Années avant l'échéance")),
        }
    documentes = {texte(d.get("ID site")) for d in lignes(wb["Dossiers baux"]) if texte(d.get("Statut pour L'Oréal")) == "Occupé"}
    sites = []
    for s in lignes(wb["Sites"]):
        ident = texte(s["ID"])
        if not ident:
            continue
        type_site = texte(s.get("Type de site"))
        sites.append({
            "id": ident,
            "priorite": nombre(s.get("Priorité")),
            "pays": texte(s.get("Pays")),
            "ville": texte(s.get("Ville")),
            "type": type_site,
            "famille": famille(type_site),
            "description": texte(s.get("Description")),
            "adresse": texte(s.get("Adresse")),
            "effectif": texte(s.get("Effectif (site)")),
            "effectif_min": nombre(s.get("Effectif min")),
            "effectif_max": nombre(s.get("Effectif max")),
            "surface": texte(s.get("Surface")),
            "surface_m2": surface_m2(s.get("Surface")),
            "echeance_nature": nature_echeance(baux.get(ident), ident in documentes),
            "installation": texte(s.get("Installation / 1re immatriculation")),
            "annee_installation": annee_installation(s.get("Installation / 1re immatriculation")),
            "occupation": texte(s.get("Occupation")),
            "bail_site": texte(s.get("Bail (connu / estimé)")),
            "signaux": texte(s.get("Signaux immobiliers")),
            "statut": texte(s.get("Statut")),
            "lat": nombre(s.get("Latitude")),
            "lon": nombre(s.get("Longitude")),
            "entites": texte(s.get("Entités juridiques")),
            "identifiants": texte(s.get("SIRET / n° registre")),
            "naf": texte(s.get("Codes NAF")),
            "source": texte(s.get("Source")),
            "precision_geocodage": texte(s.get("Précision géocodage")),
            "date_source": texte(s.get("Date de la source la plus récente")),
            "preuve": texte(s.get("Preuve d'occupation")),
            "verification": texte(s.get("Statut de vérification")),
            "note_verification": texte(s.get("Note de vérification")),
            "bail": baux.get(ident),
        })

    def table(nom, cles):
        if nom not in wb.sheetnames:
            return []
        return [{k: (texte(l.get(c)) if not isinstance(l.get(c), (int, float)) else l.get(c)) for k, c in cles.items()} for l in lignes(wb[nom])]

    return {
        "titre": "L'Oréal Europe – inventaire des sites",
        "source": {"fichier": chemin.name, "importe_le": datetime.now().isoformat(timespec="minutes")},
        "familles": FAMILLES,
        "sites": sites,
        "dossiers_baux": table("Dossiers baux", {"immeuble": "Immeuble", "ville": "Ville", "site": "ID site", "statut": "Statut pour L'Oréal",
                                                 "proprietaire": "Propriétaire", "surface": "Surface", "signature": "Signature", "entree": "Entrée",
                                                 "duree": "Durée / échéance", "nature": "Nature de l'information", "source": "Source"}),
        "evenements": table("Événements", {"date": "Date", "pays": "Pays", "site": "Site", "evenement": "Événement", "effet": "Effet sur la mobilité", "source": "Source"}),
        "historique": [h for h in table("Historique", {"site": "Site quitté", "ville": "Ville", "pays": "Pays", "arrivee": "Arrivée (année)", "depart": "Départ (année)",
                                                        "duree": "Durée sur le site (ans)", "duree_texte": "Durée publiée", "destination": "Destination",
                                                        "type": "Type de mouvement", "faits": "Faits", "source": "Source"}) if h["destination"]],
        "marche": [m for m in table("Marché", {"ville": "Ville", "pays": "Pays", "loyer": "Loyer prime bureaux (€/m²/an)", "publie": "Valeur publiée",
                                               "date": "Date", "source": "Source"}) if isinstance(m["loyer"], (int, float))],
        "liens_bnp": table("Liens BNP Paribas", {"immeuble": "Immeuble", "ville": "Ville", "site": "ID site", "surface_m2": "Surface L'Oréal (m²)",
                                                 "role": "Rôle du groupe BNP Paribas", "faits": "Faits", "source": "Source"}),
        "presse": table("Presse", {"date": "Date", "pays": "Pays", "site": "Site", "type": "Type", "resume": "Résumé", "source": "Source"}),
        "finances": table("Finances", {"pays": "Pays", "entite": "Entité", "identifiant": "Identifiant", "exercice": "Exercice", "ca": "Chiffre d'affaires",
                                       "resultat": "Résultat", "effectif": "Effectif", "commentaire": "Commentaire", "source": "Source"}),
        "regles_baux": table("Règles baux", {"pays": "Pays", "bureaux": "Durée type bureaux (ans)", "logistique": "Durée type logistique (ans)",
                                             "regle": "Règle / pratique", "source": "Source"}),
        "dictionnaire": table("Dictionnaire", {"colonne": "Colonne", "definition": "Définition"}),
        "a_completer": table("À compléter", {"point": "Point", "pourquoi": "Pourquoi", "comment": "Comment"}),
    }


if __name__ == "__main__":
    chemin = Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / "data" / "inventaire.xlsx"
    d = importer(chemin)
    SORTIE.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    geo = sum(1 for s in d["sites"] if s["lat"] is not None)
    print(f"{len(d['sites'])} sites ({geo} géolocalisés), {len(d['evenements'])} événements, {len(d['presse'])} articles, "
          f"{len(d['dossiers_baux'])} dossiers de baux -> {SORTIE.relative_to(RACINE)}")
