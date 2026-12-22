import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { PIGMENTS } from './donnees.js'
import { H, VUE_EUROPE, baux, cadrer, carte, groupes, immeubles } from './dispositions.js'

const THEMES = {
  jour: { fond: '#ECE9F1', actif: '#F3F0F8', inactif: '#CDC4D9', trait: '#B4A8C6', commune: '#A99DBA', ombre: 0.24, sol: '#ECE9F1', env: 0.34, soleil: 1.35, barre: '#3B2A4A', arc: '#21122E' },
  nuit: { fond: '#17101F', actif: '#4A3B63', inactif: '#261C33', trait: '#6E5C88', commune: '#9C8BB5', ombre: 0.5, sol: '#17101F', env: 0.26, soleil: 1.15, barre: '#CFC2E0', arc: '#F3EEF8' },
}
const N_ETAGES = 760
const doux = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export class Scene {
  constructor(hote, couche, D, geo, rappels) {
    Object.assign(this, { hote, couche, D, geo, rappels })
    this.n = D.sites.length
    this.vue = null
    this.theme = 'jour'
    const R = (this.rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }))
    R.setPixelRatio(Math.min(devicePixelRatio, 2))
    R.shadowMap.enabled = true
    R.shadowMap.type = THREE.PCFSoftShadowMap
    R.toneMapping = THREE.NoToneMapping
    R.localClippingEnabled = true
    hote.appendChild(R.domElement)
    this.monde = new THREE.Scene()
    this.monde.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 400)
    const c = (this.ctrl = new OrbitControls(this.cam, R.domElement))
    c.enableDamping = true; c.dampingFactor = 0.09; c.zoomToCursor = true; c.maxPolarAngle = 1.45; c.minDistance = 0.04; c.maxDistance = 110
    c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
    c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
    c.screenSpacePanning = false
    c.addEventListener('start', () => { this.vol = null })
    c.addEventListener('change', () => this.reveiller())
    this.soleil = new THREE.DirectionalLight('#fff', 2)
    this.soleil.castShadow = true
    this.soleil.shadow.mapSize.set(2048, 2048)
    this.soleil.shadow.radius = 5
    this.monde.add(this.soleil, this.soleil.target, new THREE.HemisphereLight('#ffffff', '#cfc2df', 0.5))
    this.construire()
    this.ecouter()
    this.changerTheme('jour')
    this.boucle = this.boucle.bind(this)
    this.taille()
    this.placerCamera({ ...VUE_EUROPE, d: 62, dir: [0, 1, 0.35] })
    this.reveiller()
    requestAnimationFrame(this.boucle)
  }

  construire() {
    const { monde, n, geo } = this
    const coupe = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.001)]
    this.solMat = new THREE.ShadowMaterial({ opacity: 0.2 })
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), this.solMat)
    sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true
    monde.add(sol)

    // Maquette
    this.terre = new THREE.Group()
    this.matA = new THREE.MeshStandardMaterial({ roughness: 0.92, clippingPlanes: coupe })
    this.matI = new THREE.MeshStandardMaterial({ roughness: 1, clippingPlanes: coupe })
    this.matT = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, clippingPlanes: coupe })
    this.pays = []
    for (const p of geo.pays) {
      const formes = p.formes.map((an) => {
        const f = new THREE.Shape(an[0].map(([x, z]) => new THREE.Vector2(x, -z)))
        an.slice(1).forEach((t) => f.holes.push(new THREE.Path(t.map(([x, z]) => new THREE.Vector2(x, -z)))))
        return f
      })
      const g = new THREE.ExtrudeGeometry(formes, { depth: p.actif ? H : H * 0.45, bevelEnabled: false })
      g.rotateX(-Math.PI / 2)
      const m = new THREE.Mesh(g, p.actif ? this.matA : this.matI)
      m.castShadow = p.actif; m.receiveShadow = true
      m.userData = { pays: p.actif ? p.nom : null }
      this.terre.add(m)
      if (p.actif) {
        const pts = []
        p.formes.forEach((an) => an.forEach((r) => r.forEach((a, k) => { const b = r[(k + 1) % r.length]; pts.push(a[0], H + 0.002, a[1], b[0], H + 0.002, b[1]) })))
        const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
        m.add(new THREE.LineSegments(lg, this.matT))
        this.pays.push(m)
      }
    }
    const pc = []
    geo.communes.forEach((c) => c.anneaux.forEach((r) => r.forEach((a, k) => { const b = r[(k + 1) % r.length]; pc.push(a[0], H + 0.0006, a[1], b[0], H + 0.0006, b[1]) })))
    this.matC = new THREE.LineBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, clippingPlanes: coupe })
    this.communes = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pc, 3)), this.matC)
    this.terre.add(this.communes)
    this.matsC = [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true, opacity: 0, clippingPlanes: coupe }))
    this.quartiers = new THREE.Group()
    geo.communes.forEach((c, k) => {
      const g = new THREE.ExtrudeGeometry(c.anneaux.map((r) => new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, -z)))), { depth: 0.0011, bevelEnabled: false })
      g.rotateX(-Math.PI / 2).translate(0, H - 0.0006, 0)
      const m = new THREE.Mesh(g, this.matsC[c.nom === 'Paris' ? 3 : k % 3]); m.receiveShadow = true
      this.quartiers.add(m)
    })
    this.terre.add(this.quartiers)
    this.matGr = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 })
    monde.add(this.terre)
    this.niveau = { cible: 0 }

    // Gouttes de pigment
    this.matG = new THREE.MeshPhysicalMaterial({ roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 })
    this.gouttes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 24), this.matG, n)
    this.gouttes.castShadow = true; this.gouttes.receiveShadow = true; this.gouttes.frustumCulled = false
    monde.add(this.gouttes)
    this.etat = new Float32Array(n * 5); this.dep = new Float32Array(n * 5); this.but = new Float32Array(n * 5)
    this.ret = new Float32Array(n)
    this.D.sites.forEach((s) => { const p = s.xz || [0, 0]; this.etat.set([p[0], 16 + (s.i % 11), p[1], 0.001, 0], s.i * 5) })
    this.dep.set(this.etat); this.but.set(this.etat)

    // Étages : une dalle = 1 000 m²
    this.matE = new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 })
    this.etages = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.05), this.matE, N_ETAGES)
    this.etages.castShadow = true; this.etages.receiveShadow = true; this.etages.frustumCulled = false; this.etages.count = 0
    for (let k = 0; k < N_ETAGES; k++) this.etages.setColorAt(k, new THREE.Color('#fff'))
    monde.add(this.etages)
    this.dalles = []; this.sortantes = null

    // Curseur des années
    this.curseur = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 9), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }))
    this.curseur.position.set(0, 4.5, -0.75); this.curseur.visible = false
    monde.add(this.curseur)

    // Loyers et trajets
    this.barres = new THREE.Group(); this.matB = new THREE.MeshStandardMaterial({ roughness: 0.5 })
    const bg = new RoundedBoxGeometry(1, 1, 1, 2, 0.04).translate(0, 0.5, 0)
    this.D.marche.forEach((m) => {
      const b = new THREE.Mesh(bg, this.matB.clone())
      b.position.set(m.xz[0], H, m.xz[1]); b.scale.set(0.62, 0.001, 0.62); b.castShadow = true
      b.userData = { ville: m.ville, h: (m.loyer / this.D.marche[0].loyer) * 7.5 }
      this.barres.add(b)
    })
    this.barres.visible = false
    monde.add(this.barres)
    this.trajets = new THREE.Group(); monde.add(this.trajets)
    this.matArc = new THREE.MeshBasicMaterial()
    this.matAnneau = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.55, 48), this.matAnneau)
    this.halo.visible = false; monde.add(this.halo)
  }

  changerTheme(t) {
    this.theme = t
    const c = THEMES[t]
    this.matA.color.set(c.actif); this.matI.color.set(c.inactif); this.matT.color.set(c.trait); this.matC.color.set(c.commune)
    this.matsC.forEach((m, k) => m.color.set(c.actif).lerp(new THREE.Color(c.trait), [0.22, 0.32, 0.42, 0][k])); this.matGr.color.set(c.trait); this.solMat.opacity = c.ombre; this.monde.environmentIntensity = c.env; this.soleil.intensity = c.soleil
    this.curseur.material.color.set(c.arc); this.matArc.color.set(c.arc); this.matAnneau.color.set(c.arc)
    this.barres.children.forEach((b) => b.material.color.set(c.barre))
    this.pig = PIGMENTS[t].map((h) => new THREE.Color(h))
    this.brume = new THREE.Color(t === 'jour' ? '#E3DEEA' : '#3A2E49')
    this.colorerDalles()
    this.sale = true; this.reveiller()
  }

  // ---- Étapes
  montrer(v) {
    const avant = this.vue
    this.vue = v
    const D = this.D
    const chg = !avant || avant.etape !== v.etape
    let L
    const pale = v.famille != null ? (s) => s.fam !== v.famille : null
    const surLaCarte = ['empreinte', 'mouvements', 'marche'].includes(v.etape) || (v.etape === 'bnp' && v.volet === 'sujets')
    this.modeCarte = surLaCarte ? { pale } : null
    if (v.etape === 'empreinte') {
      L = { camera: VUE_EUROPE }
      if (v.zone === 'france') L.camera = cadrer(D.pays.France.filter((s) => s.xz).map((s) => s.xz), 9, 1.75)
      if (v.zone === 'idf') L.camera = { c: [-6.172, H, -0.232], d: 0.33, dir: [0, 1, 0.75] }
      if (v.pays) {
        const pts = D.pays[v.pays].filter((s) => s.xz && s.lat > 30).map((s) => s.xz)
        L.camera = cadrer(pts.length ? pts : [[0, 0]], 6.5)
        this.modeCarte.pale = (s) => s.pays !== v.pays || (pale && pale(s))
      }
    } else if (v.etape === 'activites') L = groupes(D, v.par, v.groupe)
    else if (v.etape === 'surfaces') L = immeubles(D, v.type)
    else if (v.etape === 'baux') L = baux(D, v.annee, v.tout)
    else if (v.etape === 'mouvements') {
      const t = v.trajet != null ? D.trajets[v.trajet] : null
      this.modeCarte.pale = (s) => !(t ? t.vers === s : D.trajets.some((q) => q.vers === s))
      L = { camera: { ...VUE_EUROPE, d: 41 } }
      if (t) {
        const pts = [t.de, t.vers?.xz].filter(Boolean)
        L.camera = cadrer(pts, 0.09, 2.5)
        L.camera.dir = [0.15, 0.8, 1]
      }
    } else if (v.etape === 'marche') {
      this.modeCarte.pale = () => true
      const m = D.marche.find((q) => q.ville === v.ville)
      L = { camera: m ? { c: [m.xz[0], 1.2, m.xz[1]], d: 17, dir: [0.1, 0.62, 1] } : { ...VUE_EUROPE, d: 41, dir: [0.1, 0.8, 1] } }
    } else if (v.volet === 'sujets') {
      const s = v.sujet
      this.modeCarte.pale = (q) => (s === 0 ? !['S022', 'S023'].includes(q.id) : s === 1 ? q.id !== 'S049' : !(q.fam === 0 && /Siège/.test(q.type)))
      L = { camera: s === 0 ? { c: [-6.19, H, -0.25], d: 0.24, dir: [0.2, 0.9, 0.8] } : s === 1 ? { c: [D.parId.S049.xz[0], H, D.parId.S049.xz[1]], d: 2.6, dir: [0, 1, 0.6] } : { ...VUE_EUROPE, d: 42 } }
    } else L = immeubles(D, 'liens')

    this.dispo = L
    this.niveau.cible = surLaCarte ? 0 : -H - 0.05
    if (!L.gouttes && !surLaCarte) L.gouttes = D.sites.map((s) => ({ x: this.but[s.i * 5], y: -2, z: this.but[s.i * 5 + 2], r: 0, f: 1 }))
    if (surLaCarte) { this.seau = null; this.disposerCarte(L.camera.d, chg) } else this.appliquer(L.gouttes, chg ? 1.15 : 0.6, chg)
    this.poserDalles(L.etages || [])
    this.curseur.visible = v.etape === 'baux'
    if (v.etape === 'baux') { this.curseurCible = L.curseur; if (chg) this.curseur.position.x = L.curseur }
    this.barresCible = v.etape === 'marche' ? 1 : 0
    this.barres.children.forEach((b) => { b.material.transparent = true; b.material.opacity = v.ville && v.ville !== b.userData.ville ? 0.25 : 1 })
    this.tracer(v)
    const cleCam = JSON.stringify([v.etape, v.zone, v.pays, v.par, v.groupe, v.type, v.trajet, v.ville, v.volet, v.sujet])
    if (cleCam !== this.cleCam) this.voler(L.camera, chg ? 1.5 : 1.2)
    this.cleCam = cleCam
    if (v.etape === 'mouvements') L.carreau = this.carreau(L.camera.d)
    this.etiqueter()
    this.reveiller()
    return L
  }

  disposerCarte(d, forcer) {
    const seau = Math.round(Math.log2(d) * 1.6)
    if (seau === this.seau) return
    this.seau = seau
    const rayon = 2 ** (seau / 1.6) * (seau < 1 ? 0.0074 : 0.0057)
    this.rayon = rayon
    this.appliquer(carte(this.D, { rayon, pale: this.modeCarte.pale }), forcer ? 1.2 : 0.55, forcer)
  }

  appliquer(g, duree, saut) {
    this.dep.set(this.etat)
    for (let i = 0; i < this.n; i++) {
      const q = g[i] || { x: 0, y: -2, z: 0, r: 0, f: 1 }
      this.but.set([q.x, q.y, q.z, q.r, q.f], i * 5)
      this.ret[i] = saut ? ((i * 37) % this.n) / this.n * 0.55 : 0
    }
    this.t0 = performance.now(); this.duree = calme ? 0.01 : duree; this.saut = saut && !calme
    this.enMouvement = true
    if (calme) this.ret.fill(0)
  }

  poserDalles(l) {
    const meme = l.length === this.dalles.length && l.every((e, k) => e.i === this.dalles[k].i && e.x === this.dalles[k].x)
    if (meme) return
    this.dalles = l; this.tD = performance.now() + (l.length && !calme ? 350 : 0)
    this.etages.count = Math.min(l.length, N_ETAGES)
    this.colorerDalles()
    this.dallesEnCours = true
  }
  colorerDalles() {
    if (!this.dalles) return
    const c = new THREE.Color()
    this.dalles.forEach((e, k) => {
      const s = this.D.sites[e.i]
      c.copy(this.pig[s.fam])
      if (s.projet || s.statut === 'À vérifier') c.lerp(this.brume, 0.6)
      if (this.survolE != null && this.survolE !== e.i) c.lerp(this.brume, 0.35)
      this.etages.setColorAt(k, c)
    })
    if (this.etages.instanceColor) this.etages.instanceColor.needsUpdate = true
  }

  carreau(d) { return [1, 2, 5, 10, 20, 50, 100].find((k) => k / 100 > d * 0.055) || 100 }
  tracer(v) {
    this.trajets.traverse((o) => o.geometry?.dispose()); this.trajets.clear()
    this.arc = null
    if (v.etape !== 'mouvements') return
    const t = v.trajet != null ? this.D.trajets[v.trajet] : null
    const anneau = (p, r) => { const a = new THREE.Mesh(new THREE.RingGeometry(r * 0.72, r, 40), this.matAnneau); a.rotation.x = -Math.PI / 2; a.position.set(p[0], H + r * 0.16, p[1]); this.trajets.add(a) }
    if (!t) { this.D.trajets.forEach((q) => q.de && anneau(q.de, 0.36)); return }
    const d = this.dispo.camera.d
    const km = this.carreau(d), pas = km / 100, G = 14, cx = Math.round(this.dispo.camera.c[0] / pas) * pas, cz = Math.round(this.dispo.camera.c[2] / pas) * pas, pts = []
    for (let k = -G; k <= G; k++) { pts.push(cx + k * pas, H + 0.0007, cz - G * pas, cx + k * pas, H + 0.0007, cz + G * pas, cx - G * pas, H + 0.0007, cz + k * pas, cx + G * pas, H + 0.0007, cz + k * pas) }
    this.trajets.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), this.matGr))
    if (t.de) anneau(t.de, d * 0.012)
    if (t.de && t.vers?.xz) {
      const a = new THREE.Vector3(t.de[0], H, t.de[1]), b = new THREE.Vector3(t.vers.xz[0], H, t.vers.xz[1]), L = a.distanceTo(b)
      const c = new THREE.CubicBezierCurve3(a, a.clone().lerp(b, 0.2).setY(H + L * 0.62), a.clone().lerp(b, 0.8).setY(H + L * 0.62), b)
      const g = new THREE.TubeGeometry(c, 96, d * 0.0018, 8)
      this.arc = new THREE.Mesh(g, this.matArc); this.arc.userData = { n: g.index.count, t0: performance.now() + (calme ? -3000 : 900) }
      g.setDrawRange(0, 0)
      this.trajets.add(this.arc)
    }
  }

  // ---- Caméra
  poseDe({ c, d, dir }) {
    const k = this.portrait ? 2.5 : Math.max(1, 1.62 / (this.utile / this.haut))
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(d * k)
    const t = new THREE.Vector3(...c)
    return { t, p: t.clone().add(v) }
  }
  placerCamera(q) { const { t, p } = this.poseDe(q); this.ctrl.target.copy(t); this.cam.position.copy(p); this.ctrl.update() }
  voler(q, duree) {
    const { t, p } = this.poseDe(q)
    if (calme) { this.ctrl.target.copy(t); this.cam.position.copy(p); this.ctrl.update(); return }
    const o0 = this.cam.position.clone().sub(this.ctrl.target), o1 = p.clone().sub(t)
    this.vol = { t0: performance.now(), duree: duree * 1000, a: this.ctrl.target.clone(), b: t, l0: Math.log(o0.length()), l1: Math.log(o1.length()), d0: o0.normalize(), d1: o1.normalize() }
  }

  // ---- Étiquettes
  etiqueter() {
    const v = this.vue
    let e = this.dispo?.etiquettes
    if (this.modeCarte) {
      e = []
      const d = this.cam.position.distanceTo(this.ctrl.target)
      if (v.etape === 'marche') e = this.D.marche.map((m, k) => ({ x: m.xz[0], y: H + (m.loyer / this.D.marche[0].loyer) * 7.5 + 0.15, z: m.xz[1], t: m.ville, n: Math.round(m.loyer).toLocaleString('fr-FR') + ' €', agir: { ville: m.ville }, fort: !v.ville || v.ville === m.ville, p: v.ville === m.ville ? 200 : 90 - k, haut: true }))
      else if (v.etape === 'mouvements') {
        const t = v.trajet != null ? this.D.trajets[v.trajet] : null
        if (t) {
          if (t.de) e.push({ x: t.de[0], y: H, z: t.de[1], t: t.court, n: 'départ', fort: false, p: 99, haut: true, ecart: 14 })
          if (t.vers?.xz) e.push({ x: t.vers.xz[0], y: H, z: t.vers.xz[1], t: t.arriveeCourt, n: 'arrivée', agir: { site: t.vers.id }, fort: true, p: 100, haut: false, ecart: 14 })
        } else this.D.trajets.forEach((q, k) => { const p = q.de || q.vers?.xz; p && e.push({ x: p[0], y: H, z: p[1], t: q.vers ? q.vers.ville.replace(/ \(.*/, '') : q.ville, n: q.depart ? String(q.depart) : 'non daté', agir: { trajet: k }, fort: true, p: 60 + (q.km || 0) / 100, haut: true, ecart: 16 }) })
      } else if (d > 13) {
        if (v.etape === 'empreinte') this.pays.forEach((m) => {
          const ss = this.D.pays[m.userData.pays].filter((s) => s.xz && s.lat > 30)
          if (!ss.length || (v.pays && v.pays !== m.userData.pays)) return
          const x = ss.reduce((a, s) => a + s.xz[0], 0) / ss.length, z = (m.userData.pays === 'France' ? Math.max : Math.min)(...ss.map((s) => this.but[s.i * 5 + 2]))
          const n = this.D.pays[m.userData.pays].length
          const bas = m.userData.pays === 'France'
          e.push({ x, y: H, z: z + this.rayon * (bas ? 1.5 : -1.5), haut: !bas, t: m.userData.pays, n: String(n), agir: { pays: m.userData.pays }, fort: n > 2, p: n })
        })
      } else {
        const par = {}
        this.D.sites.forEach((s) => { if (s.xz && !this.modeCarte.pale?.(s)) (par[s.ville] ||= []).push(s) })
        Object.entries(par).forEach(([ville, ss]) => {
          const x = ss.reduce((a, s) => a + this.but[s.i * 5], 0) / ss.length, z = Math.max(...ss.map((s) => this.but[s.i * 5 + 2]))
          e.push({ x, y: H, z: z + this.rayon * 1.6, t: ville.replace(/ \(.*/, ''), n: ss.length > 1 ? String(ss.length) : null, agir: ss.length === 1 ? { site: ss[0].id } : null, fort: true, p: ss.length })
        })
      }
      if (v.sujet === 2 && v.volet === 'sujets' && v.etape === 'bnp') e = []
    }
    this.couche.replaceChildren()
    this.etiq = (e || []).sort((a, b) => b.p - a.p).map((q) => {
      const el = document.createElement(q.agir ? 'button' : 'span')
      el.className = 'etiq' + (q.fort ? ' fort' : '') + (q.pile ? ' pile' : '') + (this.modeCarte ? ' carte' : '')
      const t = document.createElement('b'); t.textContent = q.t; el.append(t)
      if (q.n) { const n = document.createElement('i'); n.textContent = q.n; el.append(n) }
      if (q.agir) { el.type = 'button'; el.tabIndex = -1; el.addEventListener('click', () => this.rappels.agir(q.agir)) }
      this.couche.append(el)
      return { ...q, el, l: el.offsetWidth, h: el.offsetHeight }
    })
  }
  placerEtiquettes() {
    const v = new THREE.Vector3(), pris = []
    for (const q of this.etiq || []) {
      v.set(q.x, q.y, q.z).project(this.cam)
      const x = (v.x * 0.5 + 0.5) * this.larg, y0 = (-v.y * 0.5 + 0.5) * this.haut
      const dessus = y0 - (q.ecart || 5) - q.h, dessous = y0 + (q.ecart || 3)
      let y = 0, ok = false
      for (y of q.haut ? [dessus, dessous] : q.fixe ? [dessous, dessous + q.h + 2] : [dessous, dessus]) {
        const b = [x - q.l / 2 - 3, y - 1, x + q.l / 2 + 3, y + q.h + 1]
        ok = v.z < 1 && b[0] > (this.portrait ? 0 : this.marge) && b[2] < this.larg - 4 && b[1] > 70 && b[3] < this.haut - 84 && !pris.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])
        if (ok) { pris.push(b); break }
      }
      q.el.style.transform = `translate(${(x - q.l / 2).toFixed(1)}px,${y.toFixed(1)}px)`
      q.el.style.visibility = ok ? 'visible' : 'hidden'
    }
  }

  // ---- Souris
  ecouter() {
    const el = this.rendu.domElement
    this.rayonS = new THREE.Raycaster(); this.souris = new THREE.Vector2()
    el.addEventListener('pointermove', (e) => { if (e.buttons) return; this.pt = e; this.reveiller() })
    el.addEventListener('pointerleave', () => { this.pt = null; this.survoler(null) })
    let bas = null
    el.addEventListener('pointerdown', (e) => { bas = [e.clientX, e.clientY] })
    el.addEventListener('pointerup', (e) => {
      if (!bas || Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) > 6) return
      const q = this.viser(e)
      if (q?.site) this.rappels.agir({ site: q.site.id })
      else if (q?.ville) this.rappels.agir({ ville: q.ville })
      else if (q?.pays) this.rappels.agir({ pays: q.pays })
      else this.rappels.agir({ vide: true })
    })
    // la molette doit zoomer même au-dessus d'une étiquette
    this.couche.addEventListener('wheel', (e) => { e.preventDefault(); el.dispatchEvent(new WheelEvent('wheel', e)) }, { passive: false })
    this.obs = new ResizeObserver(() => { this.taille(); this.reveiller() }); this.obs.observe(this.hote)
  }
  viser(e) {
    const r = this.rendu.domElement.getBoundingClientRect()
    this.souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.rayonS.setFromCamera(this.souris, this.cam)
    this.gouttes.boundingSphere = null; this.etages.boundingSphere = null
    const objets = [this.gouttes]
    if (this.etages.count) objets.push(this.etages)
    if (this.barresCible) objets.push(...this.barres.children)
    const h = this.rayonS.intersectObjects(objets, false)[0]
    if (h) {
      if (h.object === this.gouttes) return { site: this.D.sites[h.instanceId] }
      if (h.object === this.etages) return { site: this.D.sites[this.dalles[h.instanceId].i], etage: true }
      return { ville: h.object.userData.ville }
    }
    if (this.vue?.etape === 'empreinte') {
      const p = this.rayonS.intersectObjects(this.terre.children, false).find((k) => k.object.isMesh)
      if (p?.object.userData.pays) return { pays: p.object.userData.pays }
    }
    return null
  }
  survoler(q) {
    const cle = q ? q.site?.id || q.ville || q.pays : null
    if (cle === this.cleS && !q?.site) return
    if (cle !== this.cleS) {
      const e = q?.etage ? q.site.i : null
      if (e !== this.survolE) { this.survolE = e; this.colorerDalles() }
      this.survolG = q?.site && !q.etage ? q.site.i : null
      this.survolP = q?.pays || null
      this.rendu.domElement.style.cursor = q ? 'pointer' : 'grab'
      this.sale = true
    }
    this.cleS = cle
    this.rappels.survol(q ? { ...q, x: this.pt.clientX, y: this.pt.clientY } : null)
  }
  choisir(id) { this.choisi = id ? this.D.parId[id].i : null; this.sale = true; this.reveiller() }

  taille() {
    this.larg = this.hote.clientWidth || 800; this.haut = this.hote.clientHeight || 600
    this.portrait = this.larg < 820
    this.marge = this.portrait ? 0 : Math.min(440, this.larg * 0.34)
    this.utile = this.larg - this.marge
    this.rendu.setSize(this.larg, this.haut)
    this.cam.aspect = this.larg / this.haut
    if (this.portrait) this.cam.setViewOffset(this.larg, this.haut, 0, this.haut * 0.2, this.larg, this.haut)
    else this.cam.setViewOffset(this.larg, this.haut, -this.marge / 2, 0, this.larg, this.haut)
    this.cam.updateProjectionMatrix()
  }

  // ---- Boucle : ne dessine que lorsque quelque chose bouge
  reveiller() { this.eveil = performance.now() + 500 }
  boucle(t) {
    if (this.mort) return
    requestAnimationFrame(this.boucle)
    if (t < this.eveil || this.enMouvement || this.vol || this.dallesEnCours || this.arc) this.dessiner(performance.now())
  }
  dessiner(t) {
    const dt = Math.max(0, Math.min(0.05, (t - (this.tp || t)) / 1000)); this.tp = t
    if (this.vol) {
      const w = this.vol, k = Math.min(1, (t - w.t0) / w.duree), e = doux(k)
      this.ctrl.target.lerpVectors(w.a, w.b, e)
      const dir = w.d0.clone().lerp(w.d1, e).normalize()
      this.cam.position.copy(this.ctrl.target).addScaledVector(dir, Math.exp(w.l0 + (w.l1 - w.l0) * e))
      if (k >= 1) { this.vol = null; this.etiqueter() }
    }
    this.ctrl.update()
    const d = this.cam.position.distanceTo(this.ctrl.target)
    this.cam.near = Math.max(0.002, d * 0.02); this.cam.far = d * 6 + 60; this.cam.updateProjectionMatrix()
    if (this.modeCarte) {
      const s = this.seau
      if (!this.vol) this.disposerCarte(d / (this.poseDe({ c: [0, 0, 0], d: 1, dir: [0, 1, 0] }).p.y || 1), false)
      const loin = d > 13
      if ((s !== this.seau || loin !== this.loin) && !this.vol) { this.loin = loin; this.etiqueter() }
    }
    // maquette
    const y = this.terre.position.y
    this.terre.position.y += (this.niveau.cible - y) * (calme ? 1 : 1 - Math.exp(-dt * 5))
    this.terre.visible = this.terre.position.y > -H + 0.005 || this.niveau.cible === 0
    const pres = THREE.MathUtils.smoothstep(7 - d, 0, 5); this.matC.opacity = pres * 0.8; this.matsC.forEach((m) => { m.opacity = pres }); this.quartiers.visible = pres > 0.01
    let bouge = Math.abs(this.niveau.cible - y) > 0.002
    for (const m of this.pays) {
      const c = this.survolP === m.userData.pays && this.vue?.etape === 'empreinte' && d > 8 ? 0.14 : 0
      if (Math.abs(m.position.y - c) > 0.001) { m.position.y += (c - m.position.y) * (1 - Math.exp(-dt * 12)); bouge = true }
    }
    // gouttes
    if (this.enMouvement || this.sale) {
      const M = new THREE.Matrix4(), c = new THREE.Color(), el = (t - (this.t0 || 0)) / 1000
      let fini = true
      for (let i = 0; i < this.n; i++) {
        const k = Math.min(1, Math.max(0, (el - this.ret[i]) / this.duree)); if (k < 1) fini = false
        const e = doux(k), o = i * 5
        for (let j = 0; j < 5; j++) this.etat[o + j] = this.dep[o + j] + (this.but[o + j] - this.dep[o + j]) * e
        const dist = Math.hypot(this.but[o] - this.dep[o], this.but[o + 2] - this.dep[o + 2])
        if (this.saut && k > 0 && k < 1) this.etat[o + 1] += Math.sin(Math.PI * e) * Math.min(4, dist * 0.22)
        const r = Math.max(1e-5, this.etat[o + 3] * (i === this.survolG ? 1.25 : 1))
        M.makeScale(r, r, r).setPosition(this.etat[o], this.etat[o + 1], this.etat[o + 2])
        this.gouttes.setMatrixAt(i, M)
        const s = this.D.sites[i]
        c.copy(this.pig[s.fam]).lerp(this.brume, Math.max(this.etat[o + 4], s.sorti && this.etat[o + 4] < 0.5 ? 0.55 : 0))
        this.gouttes.setColorAt(i, c)
      }
      this.gouttes.instanceMatrix.needsUpdate = true; this.gouttes.instanceColor.needsUpdate = true
      this.sale = false; if (fini) this.enMouvement = false
    }
    // halo de sélection
    const i = this.choisi
    this.halo.visible = i != null && this.etat[i * 5 + 3] > 0.0002
    if (this.halo.visible) { const o = i * 5; this.halo.position.set(this.etat[o], this.etat[o + 1], this.etat[o + 2]); this.halo.scale.setScalar(this.etat[o + 3]); this.halo.quaternion.copy(this.cam.quaternion) }
    // dalles
    if (this.dallesEnCours) {
      const M = new THREE.Matrix4(); let fini = true
      this.dalles.forEach((q, k) => {
        const u = calme ? 1 : Math.min(1, Math.max(0, (t - this.tD - q.ordre * 11) / 420)); if (u < 1) fini = false
        const e = 1 - (1 - u) ** 3, s = u > 0 ? 1 : 1e-5
        M.makeScale(q.w * s, q.h * s, q.d * s).setPosition(q.x, q.y + (1 - e) * 3.2, q.z)
        this.etages.setMatrixAt(k, M)
      })
      this.etages.instanceMatrix.needsUpdate = true
      if (fini) this.dallesEnCours = false
    }
    if (this.curseur.visible) {
      this.curseur.position.x += (this.curseurCible - this.curseur.position.x) * (calme ? 1 : 1 - Math.exp(-dt * 11))
      this.curseur.material.opacity = 0.07
      if (Math.abs(this.curseurCible - this.curseur.position.x) > 0.005) bouge = true
    }
    // barres de loyer
    this.barres.visible = this.barresCible > 0 || this.barres.children.some((b) => b.scale.y > 0.03)
    if (this.barres.visible) this.barres.children.forEach((b, k) => {
      const c = this.barresCible * b.userData.h + 0.001, a = b.scale.y
      b.visible = this.barresCible > 0 || a > 0.03; b.scale.y += (c - a) * (calme ? 1 : 1 - Math.exp(-dt * (5.5 - k * 0.2))); if (Math.abs(c - a) > 0.005) bouge = true
    })
    if (this.arc) {
      const u = Math.min(1, Math.max(0, (t - this.arc.userData.t0) / 1300)); this.arc.geometry.setDrawRange(0, Math.floor((this.arc.userData.n * doux(u)) / 6) * 6)
      if (u >= 1) this.arc = null
    }
    // ombres à l'échelle de ce qu'on regarde
    const o = this.soleil.shadow.camera, e = d * 0.72
    if (Math.abs(o.right - e) > e * 0.04) { o.left = -e; o.right = e; o.top = e; o.bottom = -e; o.near = 0.01 * d; o.far = d * 4; this.soleil.shadow.normalBias = d * 0.0006; this.soleil.shadow.bias = -0.0004; o.updateProjectionMatrix() }
    this.soleil.target.position.copy(this.ctrl.target)
    this.soleil.position.copy(this.ctrl.target).add(new THREE.Vector3(-0.55, 1.25, 0.35).multiplyScalar(d))
    if (this.pt && !this.vol) this.survoler(this.viser(this.pt))
    if (bouge || this.sale) this.reveiller()
    this.rendu.render(this.monde, this.cam)
    this.placerEtiquettes()
  }
  detruire() { this.mort = true; this.obs.disconnect(); this.ctrl.dispose(); this.rendu.dispose(); this.rendu.domElement.remove(); this.couche.replaceChildren() }
}
