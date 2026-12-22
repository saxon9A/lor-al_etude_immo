# L'Oréal en Europe, étude immobilière

Une étude à explorer plutôt qu'un tableau de bord. Une seule scène 3D : l'Europe est une maquette, chaque site est une goutte de couleur. Les mêmes gouttes se réorganisent à chaque étape.

L'étude décrit. Elle ne note aucun site et ne prédit aucun déménagement.

## Les sept étapes

| Étape | Ce qu'on y voit | Ce qu'on peut faire |
|---|---|---|
| Empreinte | les 153 sites sur la maquette | zoomer, cliquer sur un pays ou une goutte, filtrer par activité |
| Activités | les sites en grappes | regrouper par activité, pays ou vérification, isoler un groupe |
| Surfaces | des immeubles dont un étage vaut 1 000 m² | comparer bureaux et logistique |
| Baux | les échéances année par année | faire glisser ou défiler l'année, ajouter les estimations |
| Mouvements | 11 départs documentés | suivre chaque trajet |
| Marché | les loyers prime de 12 villes | cliquer sur une ville |
| BNP Paribas | 4 immeubles liés au groupe, 3 sujets à ouvrir | ouvrir les fiches |

Commandes : flèches gauche et droite pour changer d'étape, `/` pour rechercher, Échap pour revenir. Dans la scène : glisser pour se déplacer, molette pour zoomer, clic droit pour tourner.

## Lancer en local (Git Bash, Windows)

```bash
git clone https://github.com/saxon9A/lor-al_etude_immo.git
cd lor-al_etude_immo
python -m venv .venv
source .venv/Scripts/activate
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
# puis ouvrir http://localhost:8000
```

Le site est déjà construit dans `experience/dist` : Node n'est pas nécessaire. Pour modifier l'interface : `cd experience && npm install && npm run build`.

Tests : `python -m pytest -q`

## Dossiers

- `experience/` : l'interface (React, Three.js), avec la version construite dans `experience/dist`.
- `data/inventaire.xlsx` : export du tableur. `data/loreal.json` : version lue par le site.
- `data/reperes.json` : points placés à la main pour les trajets, et corrections de coordonnées.

## Mettre à jour les données

1. Télécharger le tableur au format .xlsx et remplacer `data/inventaire.xlsx`.
2. Lancer `python scripts/importer_inventaire.py`.

## Mettre en ligne (Render)

Le `Dockerfile` et `render.yaml` construisent et servent l'interface. Renseigner `SITE_MOT_DE_PASSE` pour protéger l'accès.
