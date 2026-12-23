# L'Oréal en Europe, étude immobilière

Une étude à explorer plutôt qu'un tableau de bord. Les sites sont réunis dans des bulles qui s'ouvrent au survol, posées sur une vraie carte qui va du globe jusqu'à la rue. Les mêmes sites se réorganisent ensuite dans une scène 3D.

L'étude décrit. Elle ne note aucun site et ne prédit aucun déménagement.

## Les sept étapes

| Étape | Ce qu'on y voit | Ce qu'on peut faire |
|---|---|---|
| Empreinte | les 153 sites sur la carte | survoler une bulle pour voir ses sites, cliquer pour zoomer jusqu'à la rue, filtrer par activité |
| Activités | les sites en grappes | regrouper par activité, pays ou vérification, isoler un groupe |
| Surfaces | des immeubles dont un étage vaut 1 000 m² | comparer bureaux et logistique |
| Baux | les échéances année par année | faire glisser ou défiler l'année, ajouter les estimations |
| Mouvements | 11 départs documentés | suivre chaque trajet |
| Marché | les loyers prime de 12 villes | cliquer sur une ville |
| BNP Paribas | 4 immeubles liés au groupe, 3 sujets à ouvrir | ouvrir les fiches |

Commandes : flèches gauche et droite pour changer d'étape, `/` pour rechercher, Échap pour revenir. Sur la carte et dans la scène : glisser pour se déplacer, molette pour zoomer, clic droit pour tourner et incliner.

## La carte

- Fond : tuiles vectorielles OpenFreeMap (données OpenStreetMap), sans clé ni inscription. Une connexion internet est nécessaire. Sans elle, seuls les pays et les sites s'affichent.
- Photos aériennes, sans clé : IGN (France), PNOA (Espagne), PDOK (Pays-Bas), swisstopo (Suisse), basemap.at (Autriche), GUGiK (Pologne), Geobasis NRW (région de Düsseldorf). Ailleurs : image satellite Sentinel-2 cloudless 2016 d'EOX, à 10 m.
- À l'approche d'un site, le bâtiment le plus proche de l'adresse s'allume. Il peut différer de l'immeuble réellement occupé.

## Lancer en local (Git Bash, Windows)

```bash
cd /c/Users/DELL/Documents/LOREAL_BC
source .venv/Scripts/activate
python -m uvicorn backend.main:app --reload
# puis ouvrir http://localhost:8000
```

Le site est déjà construit dans `experience/dist` : Node n'est pas nécessaire. Pour modifier l'interface : `cd experience && npm install && npm run build`.

Tests : `python -m pytest -q`

## Dossiers

- `experience/` : la nouvelle interface (React, MapLibre, Three.js).
- `frontend/` : l'ancienne interface, conservée. Pour la revoir, remettre `"frontend"` à la place de `"experience"` dans `backend/main.py`.
- `data/inventaire.xlsx` : export du tableur. `data/loreal.json` : version lue par le site.
- `data/reperes.json` : points placés à la main pour les trajets, et corrections de coordonnées.

## Mettre à jour les données

1. Télécharger le tableur au format .xlsx et remplacer `data/inventaire.xlsx`.
2. Lancer `python scripts/importer_inventaire.py`.

## Mettre en ligne (Render)

Le `Dockerfile` et `render.yaml` construisent la nouvelle interface. Renseigner `SITE_MOT_DE_PASSE` pour protéger l'accès.
