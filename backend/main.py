"""API du tableau de bord L'Oréal Europe : sert data/loreal.json et le site construit (experience/dist).

    uvicorn backend.main:app --reload      -> http://localhost:8000

Mot de passe facultatif : variable d'environnement SITE_MOT_DE_PASSE (identifiant libre).
"""
from __future__ import annotations

import base64
import json
import os
import secrets
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

RACINE = Path(__file__).resolve().parent.parent
DONNEES = RACINE / "data" / "loreal.json"
REPERES = RACINE / "data" / "reperes.json"
FRONT = RACINE / "experience" / "dist"

app = FastAPI(title="L'Oréal Europe – sites", docs_url=None, redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1000)
_cache: dict = {}


@app.middleware("http")
async def securite(request: Request, suite):
    attendu = os.getenv("SITE_MOT_DE_PASSE")
    if attendu and request.url.path != "/api/sante":
        ok = False
        entete = request.headers.get("authorization", "")
        if entete.lower().startswith("basic "):
            try:
                _, _, mdp = base64.b64decode(entete[6:]).decode("utf-8").partition(":")
                ok = secrets.compare_digest(mdp, attendu)
            except Exception:
                ok = False
        if not ok:
            return Response("Accès protégé", status_code=401, headers={"WWW-Authenticate": 'Basic realm="LOreal Europe"'})
    reponse = await suite(request)
    reponse.headers["X-Content-Type-Options"] = "nosniff"
    reponse.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"  # requis par les tuiles OpenStreetMap
    reponse.headers["X-Frame-Options"] = "DENY"
    reponse.headers["X-Robots-Tag"] = "noindex, nofollow"
    return reponse


def lire() -> dict:
    if not DONNEES.exists():
        raise HTTPException(503, "data/loreal.json absent : lancez python scripts/importer_inventaire.py")
    t = DONNEES.stat().st_mtime
    if _cache.get("t") != t:
        _cache.update(t=t, d=json.loads(DONNEES.read_text(encoding="utf-8")))
    return _cache["d"]


@app.get("/api/donnees")
def donnees():
    return lire()


@app.get("/api/reperes")
def reperes():
    """Points placés à la main pour les trajets, positions des villes du marché et corrections de coordonnées."""
    return json.loads(REPERES.read_text(encoding="utf-8"))


@app.get("/api/sante")
def sante():
    return {"ok": True, "donnees": DONNEES.exists(), "site": (FRONT / "index.html").exists()}


if (FRONT / "assets").exists():
    app.mount("/assets", StaticFiles(directory=FRONT / "assets"), name="assets")


@app.get("/{chemin:path}")
def page(chemin: str):
    fichier = (FRONT / chemin).resolve()
    if chemin and fichier.is_file() and FRONT.resolve() in fichier.parents:
        return FileResponse(fichier)
    index = FRONT / "index.html"
    if not index.exists():
        raise HTTPException(404, "Site non construit : cd experience && npm install && npm run build")
    return FileResponse(index, headers={"Cache-Control": "no-cache"})  # la page est toujours revérifiée après une mise à jour
