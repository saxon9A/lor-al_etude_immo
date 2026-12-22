// Où se place chaque goutte à chaque étape. Une disposition = { gouttes, etages, etiquettes, camera, carte, ... }
import { forceSimulation, forceX, forceY, forceCollide } from 'd3-force'
import { packSiblings, packEnclose } from 'd3-hierarchy'
import { COURT, FAMILLES, nb, occupeSurface } from './donnees.js'

export const H = 0.32 // hauteur des pays
const cache = new Map()

// Sur la carte, les gouttes s'écartent pour rester lisibles ; plus on zoome, plus elles rejoignent leur adresse.
export function surCarte(sites, r) {
  const cle = r.toPrecision(3)
  if (cache.has(cle)) return cache.get(cle)
  const n = sites.filter((s) => s.xz).map((s) => ({ i: s.i, x: s.xz[0] + (s.i % 7) * r * 1e-3, y: s.xz[1] + (s.i % 5) * r * 1e-3, ax: s.xz[0], ay: s.xz[1] }))
  const sim = forceSimulation(n).alphaDecay(0.03).velocityDecay(0.45)
    .force('x', forceX((d) => d.ax).strength(0.16)).force('y', forceY((d) => d.ay).strength(0.16))
    .force('c', forceCollide(r * 1.1).iterations(4)).stop()
  for (let k = 0; k < 170; k++) sim.tick()
  const out = new Map(n.map((d) => [d.i, [d.x, d.y]]))
  cache.set(cle, out)
  return out
}

export function carte(D, { rayon, pale }) {
  const pos = surCarte(D.sites, rayon)
  return D.sites.map((s) => {
    const p = pos.get(s.i)
    if (!p) return { r: 0, x: 0, y: 0, z: 0, f: 1 }
    const off = pale?.(s)
    const r = rayon * (off ? 0.55 : 1)
    return { x: p[0], y: H + r, z: p[1], r, f: off ? 0.78 : 0 }
  })
}

const BANDES = {
  activite: (s) => COURT[s.famille],
  pays: (s, D) => (D.pays[s.pays].length >= 3 ? s.pays : 'Autres pays'),
  verification: (s) => ({ 'Vérifié': 'Vérifié', 'À vérifier': 'À vérifier', 'Vérifié (sortie)': 'Sortie confirmée' })[s.verification] || 'Hors contrôle',
}
export function groupes(D, par, isole) {
  const m = new Map()
  D.sites.forEach((s) => { const k = BANDES[par](s, D); (m.get(k) || m.set(k, []).get(k)).push(s) })
  let g = [...m].map(([nom, ss]) => ({ nom, ss })).sort((a, b) => b.ss.length - a.ss.length)
  const R = 0.62
  g.forEach((q) => {
    q.ss.sort((a, b) => a.fam - b.fam)
    q.c = packSiblings(q.ss.map(() => ({ r: R * 1.12 })))
    q.R = packEnclose(q.c).r
  })
  // rangées équilibrées
  const total = g.reduce((a, q) => a + q.R * 2 + 1.6, 0)
  const nRang = total > 34 ? 2 : 1
  const rangs = Array.from({ length: nRang }, () => ({ w: 0, q: [] }))
  g.forEach((q) => { const r = rangs.reduce((a, b) => (b.w < a.w ? b : a)); r.q.push(q); r.w += q.R * 2 + 1.6 })
  let z = 0
  const gouttes = [], etiquettes = []
  rangs.forEach((rg) => {
    const hmax = Math.max(...rg.q.map((q) => q.R))
    let x = -rg.w / 2
    z += hmax
    rg.q.forEach((q) => {
      const cx = x + 0.8 + q.R
      const off = isole && isole !== q.nom
      q.ss.forEach((s, k) => { gouttes[s.i] = { x: cx + q.c[k].x, y: R, z: z + q.c[k].y, r: R * (off ? 0.7 : 1), f: off ? 0.8 : 0 } })
      etiquettes.push({ x: cx, y: 0, z: z + q.R + 0.75, t: q.nom, n: String(q.ss.length), agir: { groupe: q.nom }, fort: !off, p: q.ss.length })
      q.cx = cx; q.cz = z
      x += q.R * 2 + 1.6
    })
    z += hmax + 2.6
  })
  const mz = (z - 2.6) / 2
  const cible = isole && g.find((q) => q.nom === isole)
  const larg = Math.max(...rangs.map((r) => r.w))
  return {
    gouttes, etiquettes, liste: cible ? cible.ss : null,
    camera: cible ? { c: [cible.cx, 0, cible.cz], d: Math.max(cible.R * 5.2, 12), dir: [0, 1, 0.62] } : { c: [0, 0, mz + 0.6], d: Math.max(larg * 1.16, z * 1.66), dir: [0, 1, 0.62] },
  }
}

export function immeubles(D, mode) {
  const bur = mode === 'bureaux'
  const l = mode === 'liens'
    ? D.liens.map((x) => ({ s: x.s, m: x.surface_m2, t: x.immeuble, n: x.ville }))
    : D.sites.filter((s) => occupeSurface(s) && (s.fam === 0) === bur).map((s) => ({ s, m: s.surface_m2, t: { S022: 'Ecowest', S023: 'So Ouest', S031: 'Saint-Ouen', S087: 'Lisbonne', S066: 'San Agustín', S151: 'Lavičky' }[s.id] || s.ville, n: nb(s.surface_m2) + ' m²' })).sort((a, b) => b.m - a.m)
  const h = bur || mode === 'liens' ? 0.24 : 0.105, w = mode === 'liens' ? 2.5 : bur ? 1.75 : 2.3, p = w * 0.72, pas = w + (mode === 'liens' ? 3 : 1.35)
  const etages = [], etiquettes = [], X0 = -((l.length - 1) * pas) / 2
  l.forEach((b, k) => {
    const n = Math.max(1, Math.round(b.m / 1000)), x = X0 + k * pas
    for (let e = 0; e < n; e++) etages.push({ i: b.s.i, x, y: h * (e + 0.5), z: 0, w, h: h * 0.8, d: p, ordre: k * 4 + e })
    etiquettes.push({ x, y: 0, z: p / 2 + 0.55, t: b.t, n: mode === 'liens' ? nb(b.m) + ' m²' : b.n, agir: { site: b.s.id }, fort: true, pile: true, fixe: true, p: 100 - k })
  })
  const larg = l.length * pas, haut = Math.max(...l.map((b) => b.m)) / 1000 * h
  return { etages, etiquettes, liste: l.map((b) => b.s), camera: { c: [0, haut * 0.36, 0], d: Math.max(larg * 1.22, haut * 2.55, 17), dir: [0.2, 0.3, 1] } }
}

export const AN0 = 2021, AN1 = 2038
export function baux(D, annee, tout) {
  const pas = 1.75, r = 0.58, col = {}
  const ordre = { 'Publiée': 0, 'Documentée': 1, Usuelle: 2 }
  const gouttes = D.sites.map(() => ({ x: 0, y: -2, z: 0, r: 0, f: 1 }))
  const vus = D.sites.filter((s) => s.echeance_nature && (tout || s.echeance_nature !== 'Usuelle')).sort((a, b) => ordre[a.echeance_nature] - ordre[b.echeance_nature] || a.i - b.i)
  const X = (a) => (a - (AN0 + AN1) / 2) * pas
  vus.forEach((s) => {
    const a = s.bail.annee_echeance, k = (col[a] = (col[a] || 0) + 1) - 1
    const ici = a === annee
    gouttes[s.i] = { x: X(a), y: r + k * r * 2.06, z: 0, r: ici ? r * 1.0 : r * 0.86, f: [0, 0.42, 0.8][ordre[s.echeance_nature]] * (ici ? 0.7 : 1) }
  })
  const etiquettes = []
  for (let a = AN0; a <= AN1; a++) etiquettes.push({ x: X(a), y: 0, z: 1.15, t: String(a), n: a === 2026 ? 'aujourd’hui' : null, agir: { annee: a }, fort: a === annee, pile: true, fixe: true, p: a === annee ? 200 : a === 2026 ? 150 : 50 + (a % 2) })
  return { gouttes, etiquettes, curseur: X(annee), liste: vus.filter((s) => s.bail.annee_echeance === annee), vus, camera: { c: [0.4, 2.3, 0], d: 36.5, dir: [0.05, 0.24, 1] } }
}

export function cadrer(pts, mini, marge = 1.9) {
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
  return { c: [(x0 + x1) / 2, H, (z0 + z1) / 2], d: Math.max((x1 - x0) * marge, (z1 - z0) * marge * 1.5, mini), dir: [0, 1, 0.72] }
}
export const VUE_EUROPE = { c: [0.6, H, -0.4], d: 45, dir: [0, 1, 0.95] }
export { FAMILLES }
