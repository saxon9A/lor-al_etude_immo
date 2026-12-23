// Bulles vivantes : les sites proches se regroupent dans un anneau (couleurs = activités, chiffre = nombre de sites).
// Au survol, la bulle s'ouvre et montre ses sites un par un. En zoomant, elle éclate en bulles plus petites.
import { FAMILLES, PIGMENTS } from '../donnees.js'

const NS = 'http://www.w3.org/2000/svg'
const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const px = (lon, lat, w) => [((lon + 180) / 360) * w, (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * w]
const ll = (x, y, w) => [(x / w) * 360 - 180, (Math.atan(Math.exp((0.5 - y / w) * 2 * Math.PI)) * 360) / Math.PI - 90]
const doux = (t) => 1 - (1 - t) ** 3
const el = (nom, attrs = {}, parent) => { const e = document.createElementNS(NS, nom); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e }

export const rayon = (n) => (n === 1 ? 8 : (12 + Math.sqrt(n) * 4.4) * (innerWidth < 820 ? 0.74 : 1))
const PAS = 8.4 // écart entre deux sites dans une bulle ouverte
const rayonOuvert = (n) => Math.max(rayon(n), PAS * Math.sqrt(n) + 12)
// Disposition en tournesol, triée par angle : les activités forment des secteurs, comme sur l'anneau
function tournesol(n) {
  if (n === 1) return [[0, 0]]
  const p = Array.from({ length: n }, (_, k) => { const a = k * 2.39996, r = PAS * Math.sqrt(k + 0.5); return [r * Math.cos(a), r * Math.sin(a)] })
  const ang = ([x, y]) => (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)
  return p.sort((a, b) => ang(a) - ang(b))
}

const centre = (m) => ({ m, x: m.reduce((a, q) => a + q.x, 0) / m.length, y: m.reduce((a, q) => a + q.y, 0) / m.length })

export class Bulles {
  constructor(carte, rappels) {
    this.c = carte; this.r = rappels; this.liste = []; this.cle = null
    this.svg = el('svg', { class: 'bulles' })
    this.defs = el('defs', {}, this.svg)
    this.fond = el('g', {}, this.svg)
    carte.m.getCanvasContainer().append(this.svg) // dans la carte : molette et glisser continuent de marcher par-dessus
    this.svg.addEventListener('pointerover', (e) => this.entrer(e))
    this.svg.addEventListener('pointerdown', () => clearTimeout(this.to)) // ne pas ouvrir au milieu d'un clic
    this.svg.addEventListener('pointermove', (e) => this.bouger(e))
    this.svg.addEventListener('pointerout', (e) => { if (!this.svg.contains(e.relatedTarget)) this.sortir() })
    this.teinter()
  }
  teinter() {
    this.pig = PIGMENTS[this.c.theme]
    this.defs.replaceChildren()
    this.pig.forEach((h, k) => {
      const g = el('radialGradient', { id: 'pig' + k, cx: '36%', cy: '30%', r: '75%' }, this.defs)
      el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': 0.95 }, g)
      el('stop', { offset: '.28', 'stop-color': h }, g)
      el('stop', { offset: '1', 'stop-color': h }, g)
    })
    this.cle = null
  }

  // Le globe et l'inclinaison resserrent les distances à l'écran : on les mesure au centre de l'Europe
  echelle() {
    const m = this.c.m, w = 512 * 2 ** m.getZoom(), a = [9, 47], cran = (v) => Math.max(0.25, Math.min(1.5, Math.round(v * 8) / 8))
    const o = m.project(a), k = [[10, 47], [9, 48]].map((b) => { const p = m.project(b), u = px(...a, w), v = px(...b, w); return cran(Math.hypot(p.x - o.x, p.y - o.y) / Math.hypot(u[0] - v[0], u[1] - v[1])) })
    return k.every(Number.isFinite) && m.getZoom() < 6 ? k : [1, 1]
  }
  // Regroupe les sites visibles qui se toucheraient à ce niveau de zoom
  regrouper(sites, zoom) {
    const w = 512 * 2 ** zoom, [kx, ky] = zoom < 11 ? this.echelle() : [1, 1], R = zoom < 11 ? 44 : zoom < 14 ? 30 : 17
    const p = sites.map((s) => { const [x, y] = px(s.lon, s.lat, w); return { s, x: x * kx, y: y * ky } })
    const g = [], pris = new Set(), v = p.map((a) => p.filter((b) => Math.abs(a.x - b.x) < R && Math.hypot(a.x - b.x, a.y - b.y) < R))
    const rang = new Map(p.map((a, k) => [a, k])), nb = v.map((q) => q.length)
    // la zone la plus dense d'abord
    while (pris.size < p.length) {
      let k = -1
      for (let q = 0; q < p.length; q++) if (!pris.has(p[q]) && (k < 0 || nb[q] > nb[k])) k = q
      const m = v[k].filter((q) => !pris.has(q))
      m.forEach((q) => { pris.add(q); v[rang.get(q)].forEach((o) => nb[rang.get(o)]--) })
      g.push(centre(m))
    }
    if (zoom < 11) {
      // deux bulles qui se couvriraient n'en font qu'une
      for (let ok = true; ok;) {
        ok = false
        boucle: for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
          const a = g[i], b = g[j]
          if (Math.hypot(a.x - b.x, a.y - b.y) < 0.72 * (rayon(a.m.length) + rayon(b.m.length))) { g.splice(j, 1); g[i] = centre([...a.m, ...b.m]); ok = true; break boucle }
        }
      }
      // celles qui se touchent encore s'écartent un peu
      for (let k = 0; k < 24; k++) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const a = g[i], b = g[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ra = rayon(a.m.length), rb = rayon(b.m.length), t = ra + rb + 5 - d
        if (t > 0) { const pa = (rb * rb) / (ra * ra + rb * rb); a.x -= (dx / d) * t * pa * 0.5; a.y -= (dy / d) * t * pa * 0.5; b.x += (dx / d) * t * (1 - pa) * 0.5; b.y += (dy / d) * t * (1 - pa) * 0.5 }
      }
    }
    return g.map(({ m, x, y }) => ({ ss: m.map((q) => q.s).sort((a, b) => a.fam - b.fam || a.i - b.i), ll: ll(x / kx, y / ky, w), n: m.length }))
  }

  actualiser(sites, zoom, force) {
    const palier = Math.round(zoom * 2) / 2
    const cle = palier + '|' + (palier < 6 ? this.echelle() : '') + '|' + sites.map((s) => s.i).join()
    if (cle === this.cle && !force) return false
    this.cle = cle
    const avant = new Map()
    this.liste.forEach((b) => b.ss.forEach((s) => avant.set(s.i, b)))
    const nouv = this.regrouper(sites, palier), garde = new Set()
    this.fermer(true)
    this.liste = nouv.map((g) => {
      const id = g.ss.map((s) => s.i).join()
      const ex = avant.get(g.ss[0].i)
      if (ex && ex.id === id && !force) { garde.add(ex); ex.de = this.lieu(ex); ex.ll = g.ll; ex.t = performance.now(); return ex }
      return this.creer({ ...g, id, de: ex ? this.lieu(ex) : g.ll, ne: !ex })
    })
    ;[...new Set(avant.values())].forEach((b) => { if (!garde.has(b)) { b.g.classList.add('part'); setTimeout(() => b.g.remove(), calme ? 0 : 220) } })
    this.t0 = performance.now()
    this.animer()
    return true
  }
  lieu(b) { const k = calme ? 1 : doux(Math.min(1, (performance.now() - b.t) / 460)); return [b.de[0] + (b.ll[0] - b.de[0]) * k, b.de[1] + (b.ll[1] - b.de[1]) * k] }
  animer() {
    cancelAnimationFrame(this.raf)
    const pas = () => { this.placer(); if (performance.now() - this.t0 < 500) this.raf = requestAnimationFrame(pas) }
    pas()
  }

  creer(b) {
    b.t = performance.now(); b.r = rayon(b.n)
    const f = FAMILLES.map((_, k) => b.ss.filter((s) => s.fam === k).length), tete = f.indexOf(Math.max(...f))
    b.f = f; b.teintes = this.pig
    const ext = el('g', { class: 'bulle-site' + (b.n === 1 ? ' seule' : ''), 'data-id': b.id }, this.fond), g = el('g', { class: 'corps-bulle' }, ext)
    b.g = ext; ext.__b = b
    const pouls = el('circle', { class: 'pouls', r: b.r + (b.n === 1 ? 7 : 9), fill: this.pig[tete] }, g)
    pouls.style.animationDelay = `${-((b.ss[0].i * 0.37) % 3.4)}s`
    if (b.n === 1) {
      const s = b.ss[0]
      el('circle', { class: 'goutte' + (s.sorti ? ' sortie' : ''), r: b.r, fill: `url(#pig${s.fam})`, 'data-site': s.id }, g)
      return b
    }
    const ep = Math.max(4.5, b.r * 0.19)
    b.disque = el('circle', { class: 'disque', r: b.r }, g)
    b.anneau = el('g', { class: 'anneau' }, g)
    const parts = f.filter(Boolean).length, trou = parts > 1 ? 26 : 0
    let a = 0
    f.forEach((k, i) => {
      if (!k) return
      const L = (k / b.n) * 1000, l = Math.max(2, L - trou)
      const c = el('circle', { r: b.r, fill: 'none', stroke: this.pig[i], 'stroke-width': ep, pathLength: 1000, 'stroke-dasharray': `${l} ${1000 - l}`, 'stroke-dashoffset': -(a + trou / 2), transform: 'rotate(-90)', 'stroke-linecap': 'butt' }, b.anneau)
      if (!calme) c.animate([{ strokeDasharray: '0 1000' }, { strokeDasharray: `${l} ${1000 - l}` }], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' })
      a += L
    })
    b.nombre = el('text', { class: 'nombre', 'text-anchor': 'middle', dy: '.355em', 'font-size': Math.max(13, b.r * 0.7) }, g)
    b.nombre.textContent = b.n
    return b
  }

  placer() {
    const m = this.c.m
    for (const b of this.liste) {
      const p = m.project(this.lieu(b)); b.x = p.x; b.y = p.y
      b.g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`)
    }
  }

  // ---- Ouverture : chaque site devient une goutte que l'on peut survoler et cliquer
  ouvrir(b) {
    if (this.ouverte === b || b.n < 2) return
    this.fermer()
    this.ouverte = b
    this.fond.append(b.g)
    b.g.classList.add('ouverte')
    const R = rayonOuvert(b.n), k = R / b.r
    b.disque.setAttribute('r', R); b.anneau.setAttribute('transform', `scale(${k.toFixed(3)})`); b.R = R
    b.anneau.style.setProperty('--ep', (6 / k).toFixed(2) + 'px')
    const pts = tournesol(b.n)
    b.fleur = el('g', { class: 'fleur' }, b.g)
    b.ss.forEach((s, i) => {
      const [x, y] = pts[i]
      const c = el('circle', { class: 'goutte' + (s.sorti ? ' sortie' : ''), r: 6.6, cx: x.toFixed(1), cy: y.toFixed(1), fill: `url(#pig${s.fam})`, 'data-site': s.id }, b.fleur)
      if (!calme) c.animate([{ transform: `translate(${-x}px,${-y}px) scale(.2)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: Math.min(180, i * 4), easing: 'cubic-bezier(.2,.9,.25,1.15)', fill: 'backwards' })
    })
    this.r.change?.()
  }
  fermer(sec) {
    clearTimeout(this.tf); clearTimeout(this.to)
    const b = this.ouverte
    if (!b) return
    this.ouverte = null
    this.r.survol(null)
    b.g.classList.remove('ouverte'); b.fleur?.remove(); b.fleur = null; b.R = null
    b.disque.setAttribute('r', b.r); b.anneau.removeAttribute('transform')
    if (!sec) this.r.change?.()
  }
  entrer(e) {
    const b = e.target.closest?.('.bulle-site')?.__b
    clearTimeout(this.tf)
    if (!b || e.pointerType === 'touch') return
    clearTimeout(this.to)
    if (b !== this.ouverte && b.n > 1) this.to = setTimeout(() => this.ouvrir(b), 90)
  }
  bouger(e) {
    if (e.buttons) return
    const b = e.target.closest?.('.bulle-site')?.__b
    if (!b) return
    e.stopPropagation()
    const id = e.target.dataset.site
    // l'info-bulle se place à côté de la bulle, pour ne cacher aucun site
    const bord = this.svg.getBoundingClientRect().left + b.x + (b.R || b.r) - 4
    this.r.survol({ ...(id ? { site: this.c.D.parId[id] } : { groupe: b }), x: b.n > 1 ? bord : e.clientX, y: e.clientY - (b.n > 1 ? 40 : 0) })
  }
  sortir() { clearTimeout(this.to); this.r.survol(null); this.tf = setTimeout(() => this.fermer(), 220) }

  // Rend vrai si le clic concernait une bulle
  cliquer(e) {
    const b = e.target.closest?.('.bulle-site')?.__b
    if (!b) { if (e.pointerType === 'touch' || !e.target.closest) this.fermer(); return false }
    const id = e.target.dataset.site
    if (id) this.r.agir({ site: id })
    else if (this.ouverte !== b && matchMedia('(hover: none)').matches) this.ouvrir(b)
    else this.r.zoomer(b)
    return true
  }
  choisir(id) { this.choisi = id; this.marquer() }
  marquer() { this.liste.forEach((b) => b.g.classList.toggle('choisie', !!this.choisi && b.ss.some((s) => s.id === this.choisi))) }

  // Position à l'écran de chaque site, pour enchaîner avec la scène 3D
  ecran(sites, zoom) {
    const o = new Map()
    for (const g of this.regrouper(sites, Math.round(zoom * 2) / 2)) { const p = this.c.m.project(g.ll), t = tournesol(g.n); g.ss.forEach((s, i) => o.set(s.i, [p.x + t[i][0], p.y + t[i][1]])) }
    return o
  }
  vider() { this.fermer(true); this.liste.forEach((b) => b.g.remove()); this.liste = []; this.cle = null }
  detruire() { cancelAnimationFrame(this.raf); this.vider(); this.svg.remove() }
}
