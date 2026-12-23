// Prépare public/pays.json : contour des pays étudiés (Natural Earth, 1:50m), visible de loin et sans connexion.
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'

const FR = { France: 'France', Spain: 'Espagne', Germany: 'Allemagne', 'United Kingdom': 'Royaume-Uni', Italy: 'Italie', Russia: 'Russie', Belgium: 'Belgique', Greece: 'Grèce', Portugal: 'Portugal', Czechia: 'Tchéquie', Denmark: 'Danemark', Netherlands: 'Pays-Bas', Poland: 'Pologne', Slovakia: 'Slovaquie', Austria: 'Autriche', Croatia: 'Croatie', Finland: 'Finlande', Hungary: 'Hongrie', Ireland: 'Irlande', Latvia: 'Lettonie', Norway: 'Norvège', Romania: 'Roumanie', Serbia: 'Serbie', Switzerland: 'Suisse', Sweden: 'Suède', Turkey: 'Turquie', 'Bosnia and Herz.': 'Bosnie-Herzégovine', Bulgaria: 'Bulgarie', Estonia: 'Estonie', Lithuania: 'Lituanie', Slovenia: 'Slovénie', Ukraine: 'Ukraine' }
const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)))
const a = (r) => r.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])
// Coupe à l'est (Oural) pour éviter que la Russie ne fasse le tour du globe
const EST = 66
function couper(r) {
  const q = r.map(([x, y]) => [x < -100 ? x + 360 : x, y]), o = []
  q.forEach((p, i) => { const n = q[(i + 1) % q.length], a = p[0] <= EST, b = n[0] <= EST; if (a) o.push(p); if (a !== b) o.push([EST, p[1] + ((n[1] - p[1]) * (EST - p[0])) / (n[0] - p[0])]) })
  if (o.length > 2) o.push(o[0])
  return o
}
const europe = (r) => r.some(([x, y]) => x > -32 && x < 70 && y > 26)
const f = feature(topo, topo.objects.countries).features.filter((q) => FR[q.properties.name]).map((q, id) => {
  const p = q.geometry.type === 'Polygon' ? [q.geometry.coordinates] : q.geometry.coordinates
  return { type: 'Feature', id: id + 1, properties: { nom: FR[q.properties.name] }, geometry: { type: 'MultiPolygon', coordinates: p.map((c) => c.map(couper).filter((r) => r.length > 3)).filter((c) => c.length && europe(c[0])).map((c) => c.map(a)) } }
})
writeFileSync(new URL('../public/pays.json', import.meta.url), JSON.stringify({ type: 'FeatureCollection', features: f }))
console.log(f.length, 'pays')
