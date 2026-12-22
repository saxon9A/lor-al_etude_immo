// Prépare public/geo.json : pays (Natural Earth, 1:50m) et communes de Paris et petite couronne.
// Usage : npm run geo -- chemin/communes-ile-de-france.geojson
import { readFileSync, writeFileSync } from 'node:fs'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { projection, CADRE } from '../src/projection.js'

const FR = { France: 'France', Spain: 'Espagne', Germany: 'Allemagne', 'United Kingdom': 'Royaume-Uni', Italy: 'Italie', Russia: 'Russie', Belgium: 'Belgique', Greece: 'Grèce', Portugal: 'Portugal', Czechia: 'Tchéquie', Denmark: 'Danemark', Netherlands: 'Pays-Bas', Poland: 'Pologne', Slovakia: 'Slovaquie', Austria: 'Autriche', Croatia: 'Croatie', Finland: 'Finlande', Hungary: 'Hongrie', Ireland: 'Irlande', Latvia: 'Lettonie', Norway: 'Norvège', Romania: 'Roumanie', Serbia: 'Serbie', Switzerland: 'Suisse', Sweden: 'Suède', Turkey: 'Turquie', 'Bosnia and Herz.': 'Bosnie-Herzégovine', Bulgaria: 'Bulgarie', Estonia: 'Estonie', Lithuania: 'Lituanie', Slovenia: 'Slovénie', Ukraine: 'Ukraine' }

function anneaux(geom, chemin) {
  const d = chemin(geom)
  if (!d) return []
  return d.split('M').filter(Boolean).map((s) => s.replace('Z', '').split('L').map((q) => q.split(',').map(Number)))
}
const aire = (r) => r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y }, 0) / 2
function alleger(r, pas) {
  const s = [r[0]]
  for (const q of r) { const l = s[s.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= pas) s.push(q) }
  return s
}
const arrondi = (r, n) => r.map(([x, y]) => [+x.toFixed(n), +y.toFixed(n)])

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)))
const chemin = geoPath(projection().clipExtent(CADRE)).digits(6)
const pays = []
for (const f of feature(topo, topo.objects.countries).features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  const formes = []
  for (const c of polys) {
    const an = anneaux({ type: 'Polygon', coordinates: c }, chemin).map((r) => alleger(r, 0.035)).filter((r) => r.length > 3 && Math.abs(aire(r)) > 0.006)
    if (an.length) formes.push(an.map((r) => arrondi(r, 3)))
  }
  if (formes.length) pays.push({ nom: FR[f.properties.name] || f.properties.name, actif: !!FR[f.properties.name], formes })
}
const src = process.argv[2]
let communes = []
if (src) {
  const libre = geoPath(projection()).digits(9)
  communes = JSON.parse(readFileSync(src)).features.filter((f) => /^(75|92|93|94)/.test(f.properties.code))
    .map((f) => ({ nom: f.properties.nom, anneaux: anneaux(f.geometry, libre).map((r) => arrondi(r, 5)) }))
}
writeFileSync(new URL('../public/geo.json', import.meta.url), JSON.stringify({ pays, communes }))
console.log(pays.length, 'pays,', pays.filter((x) => x.actif).length, 'avec sites,', communes.length, 'communes')
