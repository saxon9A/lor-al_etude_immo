import { AERIEN, EUROPE_SAT } from './aerien.js'

// Style de la carte : tuiles vectorielles OpenFreeMap (OpenStreetMap), photos aériennes IGN pour la France.
export const TONS = {
  nuit: { ciel: '#17101f', halo: '#4a3b63', mer: '#130d1a', terre: '#261c33', actif: '#4a3b63', survol: '#6b5689', bord: '#7d6a99', vert: '#2a2438', bati: '#4f4068', bati2: '#7d699e', route: '#5b4b75', routeF: '#7c6a99', rail: '#8b7aa6', texte: '#c9bcd9', fort: '#f3eef8', contour: '#17101f', trace: '#f3eef8', barre: '#cfc2e0', station: '#8fb4ff' },
  jour: { ciel: '#ece9f1', halo: '#ffffff', mer: '#d5cee0', terre: '#f3f0f7', actif: '#ffffff', survol: '#f7d9e5', bord: '#b4a8c6', vert: '#e6ebe3', bati: '#ddd5e8', bati2: '#cfc4de', route: '#ffffff', routeF: '#ffffff', rail: '#a79ab8', texte: '#62556f', fort: '#21122e', contour: '#ffffff', trace: '#21122e', barre: '#3b2a4a', station: '#2f5fd0' },
}
const OMT = 'omt'
const z = (...v) => ['interpolate', ['linear'], ['zoom'], ...v]
const nom = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']]
const vide = { type: 'FeatureCollection', features: [] }

export function style(theme, origine) {
  const c = TONS[theme]
  const ligne = (id, classes, couleur, larg, mini, plus = {}) => ({ id, type: 'line', source: OMT, 'source-layer': 'transportation', minzoom: mini, filter: ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': couleur, 'line-width': larg, ...plus } })
  const texte = (id, couche, mini, filtre, taille, plus = {}, couleur = c.texte) => ({ id, type: 'symbol', source: OMT, 'source-layer': couche, minzoom: mini, ...(filtre ? { filter: filtre } : {}), layout: { 'text-field': nom, 'text-font': ['Noto Sans Regular'], 'text-size': taille, 'text-max-width': 8, ...plus }, paint: { 'text-color': couleur, 'text-halo-color': c.contour, 'text-halo-width': 1.8 } })
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'sky-color': c.ciel, 'horizon-color': c.halo, 'fog-color': c.ciel, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.75, 'atmosphere-blend': theme === 'nuit' ? z(0, 0.55, 5, 0.3, 8, 0) : z(0, 0.8, 5, 0.5, 8, 0) },
    light: { anchor: 'viewport', color: '#ffffff', intensity: theme === 'nuit' ? 0.32 : 0.22, position: [1.3, 210, 35] },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      [OMT]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      satellite: { type: 'raster', tileSize: 256, maxzoom: EUROPE_SAT.max, bounds: [-32, 26, 70, 72], attribution: EUROPE_SAT.att, tiles: EUROPE_SAT.tuiles },
      ...Object.fromEntries(Object.entries(AERIEN).map(([k, a]) => ['photo-' + k, { type: 'raster', tileSize: 256, minzoom: 9, maxzoom: a.max, attribution: a.att, tiles: a.tuiles }])),
      pays: { type: 'geojson', data: origine + '/pays.json' },
      cercle: { type: 'geojson', data: vide }, trajet: { type: 'geojson', data: vide, lineMetrics: true }, depart: { type: 'geojson', data: vide },
      loyers: { type: 'geojson', data: vide }, immeubles: { type: 'geojson', data: vide },
    },
    layers: [
      { id: 'fond', type: 'background', paint: { 'background-color': c.terre } },
      { id: 'vegetation', type: 'fill', source: OMT, 'source-layer': 'landcover', minzoom: 7, filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': c.vert, 'fill-opacity': z(7, 0, 10, 0.8) } },
      { id: 'parcs', type: 'fill', source: OMT, 'source-layer': 'park', minzoom: 9, paint: { 'fill-color': c.vert, 'fill-opacity': 0.7 } },
      { id: 'mer', type: 'fill', source: OMT, 'source-layer': 'water', paint: { 'fill-color': c.mer } },
      { id: 'rivieres', type: 'line', source: OMT, 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': c.mer, 'line-width': z(8, 0.6, 14, 2.5) } },
      { id: 'pays', type: 'fill', source: 'pays', maxzoom: 9, paint: { 'fill-color': ['case', ['boolean', ['feature-state', 'survol'], false], c.survol, c.actif], 'fill-opacity': z(5, 1, 7.5, 0) } },
      { id: 'pays-bord', type: 'line', source: 'pays', maxzoom: 7, paint: { 'line-color': c.bord, 'line-width': 0.8, 'line-opacity': z(4.5, 0.9, 7, 0) } },
...['satellite', ...Object.keys(AERIEN).map((k) => 'photo-' + k)].map((id) => ({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-saturation': theme === 'nuit' ? -0.3 : -0.05, 'raster-brightness-max': theme === 'nuit' ? 0.74 : 1, 'raster-fade-duration': 250 } })),
      { id: 'frontieres', type: 'line', source: OMT, 'source-layer': 'boundary', minzoom: 5, filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.bord, 'line-width': z(5, 0.4, 10, 1.6), 'line-opacity': 0.8 } },
      { id: 'communes', type: 'line', source: OMT, 'source-layer': 'boundary', minzoom: 9, filter: ['>', ['get', 'admin_level'], 4], paint: { 'line-color': c.bord, 'line-width': 0.7, 'line-dasharray': [3, 3], 'line-opacity': 0.45 } },
      ligne('chemins', ['path', 'track'], c.route, z(15, 0.6, 19, 3), 15, { 'line-dasharray': [2, 1.5] }),
      ligne('rues', ['minor', 'service'], c.route, z(12, 0.4, 15, 2.6, 19, 16), 12),
      ligne('voies', ['tertiary', 'secondary'], c.route, z(9, 0.4, 13, 2.2, 19, 22), 9),
      ligne('axes', ['primary', 'trunk', 'motorway'], c.routeF, z(5, 0.4, 10, 1.6, 14, 4.5, 19, 28), 5),
      ligne('rails', ['rail', 'transit'], c.rail, z(10, 0.5, 16, 1.6), 10, { 'line-dasharray': [4, 2] }),
      { id: 'cercle', type: 'fill', source: 'cercle', paint: { 'fill-color': c.trace, 'fill-opacity': 0.05 } },
      { id: 'cercle-bord', type: 'line', source: 'cercle', paint: { 'line-color': c.trace, 'line-width': 1.2, 'line-dasharray': [3, 3], 'line-opacity': 0.55 } },
      { id: 'batiments-plan', type: 'fill', source: OMT, 'source-layer': 'building', minzoom: 13, maxzoom: 14.2, paint: { 'fill-color': c.bati, 'fill-opacity': z(13, 0, 14, 0.8) } },
      { id: 'batiments', type: 'fill-extrusion', source: OMT, 'source-layer': 'building', minzoom: 14, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, c.bati, 60, c.bati2], 'fill-extrusion-height': z(14, 0, 15.2, ['coalesce', ['get', 'render_height'], 6]), 'fill-extrusion-base': z(14, 0, 15.2, ['coalesce', ['get', 'render_min_height'], 0]), 'fill-extrusion-opacity': 0.92 } },
      { id: 'immeubles', type: 'fill-extrusion', source: 'immeubles', minzoom: 14, paint: { 'fill-extrusion-color': ['get', 'couleur'], 'fill-extrusion-height': z(14, 0, 15.2, ['get', 'haut']), 'fill-extrusion-base': z(14, 0, 15.2, ['get', 'bas']), 'fill-extrusion-opacity': 0.96 } },
      { id: 'loyers', type: 'fill-extrusion', source: 'loyers', paint: { 'fill-extrusion-color': ['case', ['get', 'choisi'], theme === 'nuit' ? '#e0487f' : '#c2185b', c.barre], 'fill-extrusion-height': ['get', 'haut'], 'fill-extrusion-opacity': 0.95 } },
      { id: 'trajet-lueur', type: 'line', source: 'trajet', layout: { 'line-cap': 'round' }, paint: { 'line-color': c.trace, 'line-width': 11, 'line-blur': 9, 'line-opacity': 0.35 } },
      { id: 'trajet', type: 'line', source: 'trajet', layout: { 'line-cap': 'round' }, paint: { 'line-color': c.trace, 'line-width': 3.2 } },
      { id: 'depart', type: 'circle', source: 'depart', paint: { 'circle-radius': 9, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': c.trace, 'circle-stroke-width': 2.6 } },
      texte('noms-rues', 'transportation_name', 14, ['!=', ['get', 'class'], 'path'], z(14, 11, 18, 15), { 'symbol-placement': 'line', 'text-max-width': 30 }),
      { id: 'numeros', type: 'symbol', source: OMT, 'source-layer': 'housenumber', minzoom: 17, layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5 }, paint: { 'text-color': c.texte, 'text-halo-color': c.contour, 'text-halo-width': 1 } },
      texte('eaux', 'water_name', 6, null, 12, { 'text-letter-spacing': 0.08 }),
      { id: 'stations', type: 'circle', source: OMT, 'source-layer': 'poi', minzoom: 12.5, filter: ['all', ['==', ['get', 'class'], 'railway'], ['match', ['get', 'subclass'], ['station', 'halt', 'subway'], true, false]], paint: { 'circle-radius': z(12.5, 2.5, 16, 6), 'circle-color': c.station, 'circle-stroke-color': c.contour, 'circle-stroke-width': 1.5 } },
      { ...texte('noms-stations', 'poi', 13.5, ['all', ['==', ['get', 'class'], 'railway'], ['match', ['get', 'subclass'], ['station', 'halt', 'subway'], true, false]], 12, { 'text-offset': [0, 0.9], 'text-anchor': 'top' }, c.station) },
      texte('quartiers', 'place', 11.5, ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood'], true, false], 11.5, { 'text-letter-spacing': 0.04 }),
      texte('villages', 'place', 9.5, ['match', ['get', 'class'], ['village', 'town'], true, false], z(9, 11, 14, 15)),
      texte('villes', 'place', 6, ['==', ['get', 'class'], 'city'], z(6, 11, 12, 18), {}, c.fort),
    ],
  }
}
