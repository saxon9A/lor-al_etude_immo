import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { PIGMENTS } from '../donnees.js'
import { style } from './style.js'
import { AERIEN } from './aerien.js'
import { Bulles } from './Bulles.js'

const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const FC = (features) => ({ type: 'FeatureCollection', features })
const EUROPE = [[-11, 35.2], [37, 61.5]]
const FRANCE = [[-4.9, 42.3], [8.2, 51]]
const PARIS = [[2.245, 48.848], [2.375, 48.922]]
const px = (lon, lat, w) => [((lon + 180) / 360) * w, (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * w]
const ll = (x, y, w) => [(x / w) * 360 - 180, (Math.atan(Math.exp((0.5 - y / w) * 2 * Math.PI)) * 360) / Math.PI - 90]
const doux = (t) => 1 - (1 - t) ** 3

function rond(lon, lat, m, n = 64) {
  const k = m / 111320, a = []
  for (let i = 0; i <= n; i++) { const t = (i / n) * 2 * Math.PI; a.push([lon + (k * Math.cos(t)) / Math.cos((lat * Math.PI) / 180), lat + k * Math.sin(t)]) }
  return a
}

export class Carte {
  constructor(hote, couche, D, rappels, options = {}) {
    Object.assign(this, { hote, couche, D, rappels })
    this.theme = options.theme || 'nuit'
    this.reglages = { relief: true, aerien: false, transports: true }
    this.batis = new Map()
    this.vue = null; this.etiq = []
    const m = (this.m = new maplibregl.Map({
      container: hote, style: style(this.theme, options.origine ?? location.origin), bounds: EUROPE, fitBoundsOptions: { padding: this.marges(), pitch: 24 },
      attributionControl: { compact: true }, keyboard: false, maxPitch: 78, maxZoom: 19.4, minZoom: 1.6, dragRotate: true, canvasContextAttributes: { antialias: true }, fadeDuration: 200,
    }))
    m.touchZoomRotate.enableRotation()
    fetch((options.origine ?? location.origin) + '/pays.json').then((r) => r.json()).then((d) => { this.contours = Object.fromEntries(d.features.map((f) => [f.properties.nom, f.geometry.coordinates])); this.choisirPhoto() }).catch(() => {})
    this.bulles = new Bulles(this, { agir: rappels.agir, survol: rappels.survol, zoomer: (b) => this.zoomerSur(b), change: () => this.placer() })
    m.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), 'bottom-right')
    m.on('style.load', () => this.habiller())
    m.on('error', (e) => { if (e.sourceId === 'omt' || /openfreemap/.test(e.error?.url || e.error?.message || '')) { if (!this.tuilesOK) this.rappels.fond?.(false) } })
    m.on('sourcedata', (e) => { if (e.sourceId === 'omt' && e.tile && !this.tuilesOK) { this.tuilesOK = true; this.rappels.fond?.(true) }; if (e.sourceId === 'omt' && e.tile) batis() })
    m.on('zoom', () => this.regrouper())
    m.on('render', () => { this.bulles.placer(); this.placer() })
    m.on('move', () => { const cap = Math.round(m.getBearing() / 3) * 3; if (cap !== this.cap) { this.cap = cap; this.signaler() } })
    const batis = () => { clearTimeout(this.tb); this.tb = setTimeout(() => this.colorerBatis(), 250) }
    m.on('moveend', () => { this.choisirPhoto(); this.etiqueter(); batis() })
    m.on('idle', batis)
    m.on('mousemove', (e) => this.survoler(e))
    m.on('mouseout', () => this.survoler(null))
    m.on('click', (e) => { if (this.bulles.cliquer(e.originalEvent)) return; const q = this.viser(e.point); if (q) this.rappels.agir(q) })
    this.obs = new ResizeObserver(() => m.resize()); this.obs.observe(hote)
  }
  signaler() { this.rappels.camera?.({ cap: this.cap || 0, photo: this.photo ? AERIEN[this.photo].nom : null, loin: this.m.getZoom() < 13.5 }) }
  // Photo détaillée du pays au centre de l'écran, s'il en existe une
  choisirPhoto() {
    if (!this.contours) return
    const { lng, lat } = this.m.getCenter()
    const k = Object.keys(AERIEN).find((c) => {
      const a = AERIEN[c], z = a.zone
      return (!z || (lng > z[0] && lng < z[2] && lat > z[1] && lat < z[3])) && this.contours[a.pays]?.some((p) => distancePoly([lng, lat], p[0]) < 2500)
    }) || null
    if (k !== this.photo) { this.photo = k; this.appliquerReglages() }
    this.signaler()
  }
  marges(fiche) {
    const L = this.hote.clientWidth, H = this.hote.clientHeight
    return L < 820 ? { left: 16, right: 16, top: 70, bottom: H * 0.46 } : { left: Math.min(430, L * 0.33), right: fiche ? 410 : 40, top: 70, bottom: 96 }
  }

  habiller() {
    this.pret = true; this.hL = undefined
    this.appliquerReglages()
    this.bulles.teinter()
    if (this.vue) this.contenu()
    this.batisSource()
  }
  changerTheme(t) {
    if (t === this.theme) return
    this.theme = t; this.pret = false
    this.m.setStyle(style(t, location.origin), { diff: false })
  }
  regler(p) { Object.assign(this.reglages, p); this.appliquerReglages(); if (p.relief != null) this.m.easeTo({ pitch: p.relief ? 58 : 0, bearing: p.relief ? this.m.getBearing() : 0, duration: calme ? 0 : 700 }) }
  appliquerReglages() {
    if (!this.pret) return
    const v = (id, ok) => this.m.setLayoutProperty(id, 'visibility', ok ? 'visible' : 'none'), r = this.reglages
    v('satellite', r.aerien); for (const k in AERIEN) v('photo-' + k, r.aerien && k === this.photo)
    v('stations', r.transports); v('noms-stations', r.transports); v('rails', r.transports)
    this.m.setPaintProperty('batiments', 'fill-extrusion-opacity', r.aerien ? 0.12 : 0.92)
    for (const id of ['rues', 'voies', 'chemins']) this.m.setPaintProperty(id, 'line-opacity', r.aerien ? 0.25 : 1)
    this.m.setPaintProperty('axes', 'line-opacity', r.aerien ? 0.4 : 1)
  }
  zoomer(d) { this.m.easeTo({ zoom: this.m.getZoom() + d, duration: calme ? 0 : 350 }) }
  nord() { this.m.easeTo({ bearing: 0, pitch: 0, duration: calme ? 0 : 600 }) }

  // ---- Bulles
  visibles() { return this.active ? this.D.sites.filter((s) => s.lat != null && !this.pale?.(s)) : [] }
  regrouper(force) { if (this.pret && this.bulles.actualiser(this.visibles(), this.m.getZoom(), force)) { this.bulles.marquer(); this.etiqueter() } }
  zoomerSur(b) {
    const p = b.ss.map((s) => [s.lon, s.lat]), z = this.m.getZoom()
    const etendue = Math.max(...p.map((q) => Math.abs(q[0] - p[0][0]) + Math.abs(q[1] - p[0][1])))
    this.rappels.survol(null)
    if (etendue < 0.0004) this.voler({ center: b.ll, zoom: Math.max(16.6, z), pitch: this.reglages.relief ? 58 : 0 }, 1300)
    else {
      const c = this.m.cameraForBounds(boite(p), { padding: this.marges(), maxZoom: 16.2 }), incl = z > 9 ? 52 : 38
      if (c && c.zoom > z + 1.2) this.aller({ b: boite(p), incl, max: 16.2, marge: 40 })
      else this.aller({ centre: b.ll, zoom: z + 1.6, incl })
    }
  }

  // ---- Étapes
  montrer(v, bouger = true) {
    const saut = !this.active
    this.vue = v; this.active = true
    const D = this.D
    const fam = v.famille != null ? (s) => s.fam !== v.famille : null
    let cam = { b: EUROPE, incl: 24 }
    this.pale = fam
    if (v.etape === 'empreinte') {
      if (v.zone === 'france') cam = { b: FRANCE, incl: 30 }
      if (v.zone === 'idf') cam = { b: PARIS, incl: 50, cap: -14, plus: 1.1 }
      if (v.pays) {
        const s = D.pays[v.pays].filter((q) => q.lat > 30)
        this.pale = (q) => q.pays !== v.pays || !!fam?.(q)
        if (s.length) cam = { b: boite(s.map((q) => [q.lon, q.lat])), incl: 36, max: 9.5 }
      }
    } else if (v.etape === 'mouvements') {
      const t = v.trajet != null ? D.trajets[v.trajet] : null
      this.pale = (s) => !(t ? t.vers === s : D.trajets.some((q) => q.vers === s))
      if (t) { const p = [t.de, t.vers && [t.vers.lon, t.vers.lat]].filter(Boolean); cam = { b: boite(p), incl: 45, max: 15.2, marge: 60 } }
    } else if (v.etape === 'marche') {
      const m = D.marche.find((q) => q.ville === v.ville)
      this.pale = () => true
      cam = m ? { centre: m.ll, zoom: 6.2, incl: 55 } : { b: EUROPE, incl: 46 }
    } else if (v.etape === 'bnp') {
      const ok = [['S022', 'S023'], ['S049'], null][v.sujet]
      this.pale = (s) => (ok ? !ok.includes(s.id) : !(s.fam === 0 && /Siège/.test(s.type)))
      if (v.sujet === 0) cam = { b: boite(['S022', 'S023'].map((k) => [D.parId[k].lon, D.parId[k].lat])), incl: 58, cap: -28, max: 15.1, marge: 30, plus: 0.3 }
      if (v.sujet === 1) cam = { centre: [D.parId.S049.lon, D.parId.S049.lat], zoom: 12.5, incl: 45 }
    }
    const cle = JSON.stringify([v.etape, v.zone, v.pays, v.trajet, v.ville, v.sujet])
    if (bouger && (saut || cle !== this.cle)) this.aller(cam, saut)
    this.cam = cam
    this.cle = cle
    this.contenu()
  }
  voler(o, ms) { this.m.flyTo({ ...o, duration: calme ? 0 : ms, curve: 1.3, essential: true }) }
  aller(c, saut) {
    const incl = this.reglages.relief ? c.incl : 0
    const { lng, lat } = this.m.getCenter()
    let o = { center: c.centre, zoom: c.zoom }
    if (c.b) {
      const p = this.marges(), k = c.marge || 0
      o = this.m.cameraForBounds(c.b, { padding: { left: p.left + k, right: p.right + k, top: p.top + k, bottom: p.bottom + k }, maxZoom: c.max || 16, bearing: c.cap || 0 }) || { center: [lng, lat], zoom: 4 }
      if (c.plus) o = { ...o, center: [(c.b[0][0] + c.b[1][0]) / 2, (c.b[0][1] + c.b[1][1]) / 2], zoom: o.zoom + c.plus, padding: p }
    } else o.padding = this.marges()
    this.voler({ center: o.center, zoom: o.zoom, padding: o.padding || { left: 0, right: 0, top: 0, bottom: 0 }, bearing: c.cap || 0, pitch: incl }, saut ? 0 : 1250)
  }
  recadrer() { this.aller(this.cam) }
  quitter() { this.active = false; this.bulles.vider(); this.couche.replaceChildren(); this.etiq = [] }

  contenu() {
    if (!this.pret) return
    const v = this.vue, D = this.D
    this.regrouper()
    // loyers
    const maxi = D.marche[0].loyer
    const cibleL = v.etape === 'marche' ? 1 : 0
    if (cibleL !== this.hL || v.ville !== this.vL) {
      const de = this.hL || 0, t0 = performance.now(); this.hL = cibleL; this.vL = v.ville
      const pas = () => {
        const k = calme ? 1 : Math.min(1, (performance.now() - t0) / 900), h = de + (cibleL - de) * doux(k)
        this.m.getSource('loyers')?.setData(FC(h < 0.01 ? [] : D.marche.map((m) => ({ type: 'Feature', properties: { ville: m.ville, choisi: m.ville === v.ville, haut: (m.loyer / maxi) * 820000 * h }, geometry: { type: 'Polygon', coordinates: [rond(m.ll[0], m.ll[1], 40000, 6)] } }))))
        if (k < 1 && this.hL === cibleL) requestAnimationFrame(pas)
      }
      pas()
    }
    this.tracer(v.etape === 'mouvements' ? v : null)
    this.etiqueter()
  }
  tracer(v) {
    cancelAnimationFrame(this.rafT)
    const S = this.m.getSource('trajet'), P = this.m.getSource('depart')
    if (!v) { S.setData(FC([])); P.setData(FC([])); return }
    const D = this.D, t = v.trajet != null ? D.trajets[v.trajet] : null
    P.setData(FC((t ? [t] : D.trajets).filter((q) => q.de).map((q) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: q.de } }))))
    if (!t || !t.de || !t.vers) { S.setData(FC([])); return }
    const w = 1e6, a = px(...t.de, w), b = px(t.vers.lon, t.vers.lat, w), L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const c = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * L * 0.28, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * L * 0.28]
    const pts = Array.from({ length: 81 }, (_, k) => { const u = k / 80, i = 1 - u; return ll(i * i * a[0] + 2 * i * u * c[0] + u * u * b[0], i * i * a[1] + 2 * i * u * c[1] + u * u * b[1], w) })
    const t0 = performance.now() + (calme ? -9999 : 900)
    const pas = () => {
      const u = Math.min(1, Math.max(0, (performance.now() - t0) / 1500)), n = Math.max(2, Math.round(doux(u) * 80) + 1)
      S.setData(FC(u > 0 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.slice(0, n) } }] : []))
      if (u < 1) this.rafT = requestAnimationFrame(pas)
    }
    pas()
  }

  // ---- Un site : on descend jusqu'à l'immeuble
  choisir(id, approcher) {
    this.choisi = id; this.bulles.choisir(id)
    if (!this.pret) return
    const s = id && this.D.parId[id]
    this.m.getSource('cercle').setData(FC(s && s.lat != null && !s.approx ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [rond(s.lon, s.lat, 500)] } }] : []))
    if (s && s.lat != null && approcher) {
      this.voler({ center: [s.lon, s.lat], zoom: s.approx ? 12.5 : 16.3, pitch: this.reglages.relief ? 60 : 0, bearing: -22, padding: this.marges(true) }, 1900)
    }
    this.etiqueter()
  }

  // Allume l'immeuble de chaque site visible : celui qui contient l'adresse, sinon le plus proche à moins de 45 m
  colorerBatis() {
    if (!this.pret || !this.active || this.m.getZoom() < 14.6) return
    const B = this.m.getBounds(); let neuf = false, tous = null
    for (const s of this.D.sites) {
      if (s.lat == null || s.approx || s.sorti || this.batis.has(s.id) || !B.contains([s.lon, s.lat])) continue
      tous ||= this.m.querySourceFeatures('omt', { sourceLayer: 'building', filter: ['!=', ['get', 'hide_3d'], true] })
      let mieux = null, dm = 45
      for (const q of tous) {
        const polys = q.geometry.type === 'Polygon' ? [q.geometry.coordinates] : q.geometry.type === 'MultiPolygon' ? q.geometry.coordinates : []
        for (const c of polys) { if (Math.abs(c[0][0][1] - s.lat) > 0.004 || Math.abs(c[0][0][0] - s.lon) > 0.006) continue; const d = distancePoly([s.lon, s.lat], c[0]); if (d < dm || (d === 0 && mieux && (q.properties.render_height || 0) > mieux.haut)) { dm = d; mieux = { c, haut: q.properties.render_height || 8, bas: q.properties.render_min_height || 0 } } }
      }
      if (mieux) { this.batis.set(s.id, mieux); neuf = true }
    }
    if (neuf) this.batisSource()
  }
  batisSource() {
    if (!this.pret) return
    this.m.getSource('immeubles').setData(FC([...this.batis].map(([id, b]) => {
      const s = this.D.parId[id], o = b.c[0], cx = o.reduce((a, p) => a + p[0], 0) / o.length, cy = o.reduce((a, p) => a + p[1], 0) / o.length
      return { type: 'Feature', properties: { id, couleur: PIGMENTS[this.theme][s.fam], haut: b.haut + 0.6, bas: b.bas }, geometry: { type: 'Polygon', coordinates: b.c.map((r) => r.map(([x, y]) => [cx + (x - cx) * 1.015, cy + (y - cy) * 1.015])) } }
    })))
  }

  // ---- Souris
  viser(p) {
    if (!this.pret) return null
    const b = this.m.queryRenderedFeatures(p, { layers: ['immeubles', 'loyers'] })[0]
    if (b) return b.properties.ville ? { ville: b.properties.ville } : { site: b.properties.id }
    if (this.vue?.etape === 'empreinte' && this.m.getZoom() < 7) { const q = this.m.queryRenderedFeatures(p, { layers: ['pays'] })[0]; if (q) return { pays: q.properties.nom, idPays: q.id } }
    return null
  }
  survoler(e) {
    if (e?.originalEvent.target.closest?.('.bulle-site')) return
    const q = e && !this.m.isMoving() ? this.viser(e.point) : null
    if (q?.idPays !== this.paysS) {
      if (this.paysS != null) this.m.setFeatureState({ source: 'pays', id: this.paysS }, { survol: false })
      this.paysS = q?.idPays
      if (this.paysS != null) this.m.setFeatureState({ source: 'pays', id: this.paysS }, { survol: true })
    }
    this.m.getCanvas().style.cursor = q ? 'pointer' : ''
    this.rappels.survol(q ? { ...q, site: q.site ? this.D.parId[q.site] : null, x: e.originalEvent.clientX, y: e.originalEvent.clientY } : null)
  }

  // ---- Étiquettes de l'étude (les noms de lieux viennent de la carte)
  etiqueter() {
    if (!this.active || !this.vue) return
    const v = this.vue, D = this.D, zoom = this.m.getZoom(), e = []
    if (v.etape === 'marche') D.marche.forEach((m, k) => e.push({ ll: m.ll, t: m.ville, n: Math.round(m.loyer).toLocaleString('fr-FR') + ' €', agir: { ville: m.ville }, fort: !v.ville || v.ville === m.ville, p: v.ville === m.ville ? 300 : 100 - k, ecart: 10 }))
    else if (v.etape === 'mouvements') {
      const t = v.trajet != null ? D.trajets[v.trajet] : null
      if (t) {
        if (t.de) e.push({ ll: t.de, t: t.court, n: 'départ', p: 99, ecart: 16 })
        if (t.vers) e.push({ ll: [t.vers.lon, t.vers.lat], t: t.arriveeCourt, n: 'arrivée', agir: { site: t.vers.id }, fort: true, p: 100, haut: true, ecart: 18 })
      } else D.trajets.forEach((q, k) => { const p = q.de || [q.vers.lon, q.vers.lat]; e.push({ ll: p, t: q.vers ? q.vers.ville.replace(/ \(.*/, '') : q.ville, n: q.depart ? String(q.depart) : 'non daté', agir: { trajet: k }, fort: true, p: 60 + (q.km || 0) / 100, haut: true, ecart: 16 }) })
    } else {
      const G = this.bulles.liste, villes = (b) => { const o = {}; b.ss.forEach((s) => { const n = s.ville.replace(/ \(.*/, ''); o[n] = (o[n] || 0) + 1 }); return Object.entries(o).sort((a, c) => c[1] - a[1]) }
      if (zoom < 5.6 && v.etape === 'empreinte') {
        const vus = new Set()
        ;[...G].sort((a, b) => b.n - a.n).forEach((b) => { const o = {}; b.ss.forEach((s) => { o[s.pays] = (o[s.pays] || 0) + 1 }); const [n, k] = Object.entries(o).sort((a, c) => c[1] - a[1])[0]; if (vus.has(n) || k < b.n * 0.75 || b.ss[0].lat < 30) return; vus.add(n); e.push({ ll: b.ll, b, t: n, agir: { pays: n }, fort: D.pays[n].length > 2, p: D.pays[n].length, haut: true }) })
      } else G.forEach((b) => {
        const n = b.n === 1 && zoom >= 13 ? b.ss[0].nom || b.ss[0].type : villes(b)[0][0]
        e.push({ ll: b.ll, b, t: n, agir: b.n === 1 ? { site: b.ss[0].id } : { bulle: b }, fort: true, p: b.ss.some((s) => s.id === this.choisi) ? 500 : b.n + (b.ss[0].nom ? 5 : 0) })
      })
    }
    this.couche.replaceChildren()
    this.etiq = e.sort((a, b) => b.p - a.p).map((q) => {
      const el = document.createElement(q.agir ? 'button' : 'span')
      el.className = 'etiq carte' + (q.fort ? ' fort' : '')
      const b = document.createElement('b'); b.textContent = q.t; el.append(b)
      if (q.n) { const n = document.createElement('i'); n.textContent = q.n; el.append(n) }
      if (q.agir) { el.type = 'button'; el.tabIndex = -1; el.addEventListener('click', () => (q.agir.bulle ? this.zoomerSur(q.agir.bulle) : this.rappels.agir(q.agir))) }
      this.couche.append(el)
      return { ...q, el, l: el.offsetWidth, h: el.offsetHeight }
    })
    this.placer()
  }
  placer() {
    if (!this.active) return
    const L = this.hote.clientWidth, H = this.hote.clientHeight, g = L < 820 ? 0 : Math.min(430, L * 0.32), droite = this.choisi && L >= 820 ? L - 400 : L - 4
    // les bulles sont prioritaires : aucune étiquette ne les recouvre
    const pris = this.bulles.liste.map((b) => { const r = (b.R ? b.R + 6 : b.r + 3); return Object.assign([b.x - r, b.y - r, b.x + r, b.y + r], { b }) })
    for (const q of this.etiq) {
      const p = q.b ? { x: q.b.x, y: q.b.y } : this.m.project(q.ll), x = p.x
      if (q.b) q.ecart = (q.b.R || q.b.r) + 6
      let ok = false, y = 0
      for (y of q.haut ? [p.y - q.ecart - q.h, p.y + q.ecart] : [p.y + q.ecart, p.y - q.ecart - q.h]) {
        const b = [x - q.l / 2 - 3, y - 1, x + q.l / 2 + 3, y + q.h + 1]
        ok = b[0] > g && b[2] < droite && b[1] > 68 && b[3] < H - 84 && !pris.some((r) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1])
        if (ok) { pris.push(b); break }
      }
      q.el.style.transform = `translate(${(x - q.l / 2).toFixed(1)}px,${y.toFixed(1)}px)`
      q.el.style.visibility = ok ? 'visible' : 'hidden'
    }
  }
  // Position à l'écran de chaque goutte : sert à enchaîner avec la scène 3D
  ecran() { const s = this.D.sites.filter((q) => q.lat != null); return this.bulles.ecran(s, this.m.getZoom()) }
  detruire() { clearTimeout(this.tb); this.bulles.detruire(); cancelAnimationFrame(this.rafT); this.obs.disconnect(); this.couche.replaceChildren(); this.m.remove() }
}

function boite(p) { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); const e = p.length < 2 ? 0.004 : 0; return [[Math.min(...x) - e, Math.min(...y) - e], [Math.max(...x) + e, Math.max(...y) + e]] }
function distancePoly([x, y], r) {
  const kx = 111320 * Math.cos((y * Math.PI) / 180), ky = 111320
  let dedans = false, d = Infinity
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) dedans = !dedans
    const ux = (bx - ax) * kx, uy = (by - ay) * ky, vx = (x - ax) * kx, vy = (y - ay) * ky, k = Math.max(0, Math.min(1, (vx * ux + vy * uy) / (ux * ux + uy * uy || 1)))
    d = Math.min(d, Math.hypot(vx - k * ux, vy - k * uy))
  }
  return dedans ? 0 : d
}
