import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { PIGMENTS } from './donnees.js'
import { baux, groupes, immeubles } from './dispositions.js'

const THEMES = {
  jour: { ombre: 0.24, env: 0.34, soleil: 1.35, trait: '#21122E', brume: '#E3DEEA' },
  nuit: { ombre: 0.5, env: 0.26, soleil: 1.15, trait: '#F3EEF8', brume: '#3A2E49' },
}
const N_ETAGES = 760
const doux = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export class Scene {
  constructor(hote, couche, D, rappels) {
    Object.assign(this, { hote, couche, D, rappels })
    this.n = D.sites.length
    this.vue = null
    this.theme = 'jour'
    const R = (this.rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }))
    R.setPixelRatio(Math.min(devicePixelRatio, 2))
    R.shadowMap.enabled = true
    R.shadowMap.type = THREE.PCFSoftShadowMap
    R.toneMapping = THREE.NoToneMapping
    hote.appendChild(R.domElement)
    this.monde = new THREE.Scene()
    this.monde.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 400)
    const c = (this.ctrl = new OrbitControls(this.cam, R.domElement))
    c.enableDamping = true; c.dampingFactor = 0.09; c.zoomToCursor = true; c.maxPolarAngle = 1.45; c.minDistance = 6; c.maxDistance = 110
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
    this.placerCamera({ c: [0, 0, 0], d: 40, dir: [0, 1, 0.62] })
    this.reveiller()
    requestAnimationFrame(this.boucle)
  }

  construire() {
    const { monde, n } = this
    this.solMat = new THREE.ShadowMaterial({ opacity: 0.2 })
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), this.solMat)
    sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true
    monde.add(sol)

    // Gouttes de pigment
    this.matG = new THREE.MeshPhysicalMaterial({ roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 })
    this.gouttes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 24), this.matG, n)
    this.gouttes.castShadow = true; this.gouttes.receiveShadow = true; this.gouttes.frustumCulled = false
    monde.add(this.gouttes)
    this.etat = new Float32Array(n * 5); this.dep = new Float32Array(n * 5); this.but = new Float32Array(n * 5)
    this.ret = new Float32Array(n)
    this.D.sites.forEach((s) => this.etat.set([(s.i % 13) - 6, 12, (s.i % 7) - 3, 0.001, 0], s.i * 5))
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

    this.matAnneau = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.55, 48), this.matAnneau)
    this.halo.visible = false; monde.add(this.halo)
  }

  changerTheme(t) {
    this.theme = t
    const c = THEMES[t]
    this.solMat.opacity = c.ombre; this.monde.environmentIntensity = c.env; this.soleil.intensity = c.soleil
    this.curseur.material.color.set(c.trait); this.matAnneau.color.set(c.trait)
    this.pig = PIGMENTS[t].map((h) => new THREE.Color(h))
    this.brume = new THREE.Color(c.brume)
    this.colorerDalles()
    this.sale = true; this.reveiller()
  }

  // ---- Étapes
  montrer(v, depuis) {
    const avant = this.active ? this.vue : null
    this.vue = v; this.active = true
    const D = this.D, chg = !avant || avant.etape !== v.etape
    const L = v.etape === 'activites' ? groupes(D, v.par, v.groupe) : v.etape === 'surfaces' ? immeubles(D, v.type) : v.etape === 'baux' ? baux(D, v.annee, v.tout) : immeubles(D, 'liens')
    this.dispo = L
    const cleCam = JSON.stringify([v.etape, v.par, v.groupe, v.type])
    if (depuis) { this.vol = null; this.placerCamera(L.camera); this.depuisEcran(depuis) } else if (cleCam !== this.cleCam) this.voler(L.camera, chg ? 1.5 : 1.2)
    this.cleCam = cleCam
    if (!L.gouttes) L.gouttes = D.sites.map((s) => ({ x: this.etat[s.i * 5], y: this.etat[s.i * 5 + 1], z: this.etat[s.i * 5 + 2], r: 0, f: 1 }))
    this.appliquer(L.gouttes, chg ? 1.15 : 0.6, chg)
    this.poserDalles(L.etages || [])
    this.curseur.visible = v.etape === 'baux'
    if (v.etape === 'baux') { this.curseurCible = L.curseur; if (chg) this.curseur.position.x = L.curseur }
    this.etiqueter()
    this.reveiller()
    return L
  }

  // Enchaînement avec la carte : les gouttes partent de l'endroit où elles sont à l'écran, ou y retournent
  pointDe([x, y], r) {
    const v = new THREE.Vector3((x / this.larg) * 2 - 1, -(y / this.haut) * 2 + 1, 0.5)
    v.unproject(this.cam).sub(this.cam.position).normalize()
    const d = this.cam.position.distanceTo(this.ctrl.target)
    return [this.cam.position.clone().addScaledVector(v, d), (r / this.haut) * 2 * Math.tan((this.cam.fov * Math.PI) / 360) * d]
  }
  depuisEcran(px) {
    this.cam.updateMatrixWorld()
    this.D.sites.forEach((s) => { const q = px.get(s.i); if (!q) return; const [p, r] = this.pointDe(q, 7); this.etat.set([p.x, p.y, p.z, r, 0], s.i * 5) })
  }
  versEcran(px) {
    this.cam.updateMatrixWorld()
    this.poserDalles([]); this.curseur.visible = false; this.couche.replaceChildren(); this.etiq = []
    this.appliquer(this.D.sites.map((s) => { const q = px.get(s.i); if (!q) return null; const [p, r] = this.pointDe(q, 7); return { x: p.x, y: p.y, z: p.z, r, f: 0 } }), 0.75, false)
    this.active = false; this.reveiller()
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
    if (!this.active) return
    const e = this.dispo?.etiquettes
    this.couche.replaceChildren()
    this.etiq = (e || []).sort((a, b) => b.p - a.p).map((q) => {
      const el = document.createElement(q.agir ? 'button' : 'span')
      el.className = 'etiq' + (q.fort ? ' fort' : '') + (q.pile ? ' pile' : '')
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
    const h = this.rayonS.intersectObjects(objets, false)[0]
    if (h) {
      if (h.object === this.gouttes) return { site: this.D.sites[h.instanceId] }
      return { site: this.D.sites[this.dalles[h.instanceId].i], etage: true }
    }
    return null
  }
  survoler(q) {
    const cle = q ? q.site.id : null
    if (cle === this.cleS && !q?.site) return
    if (cle !== this.cleS) {
      const e = q?.etage ? q.site.i : null
      if (e !== this.survolE) { this.survolE = e; this.colorerDalles() }
      this.survolG = q?.site && !q.etage ? q.site.i : null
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
    if (t < this.eveil || this.enMouvement || this.vol || this.dallesEnCours) this.dessiner(performance.now())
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
    this.cam.near = d * 0.02; this.cam.far = d * 6 + 60; this.cam.updateProjectionMatrix()
    let bouge = false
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
    // ombres à l'échelle de ce qu'on regarde
    const o = this.soleil.shadow.camera, e = d * 0.72
    if (Math.abs(o.right - e) > e * 0.04) { o.left = -e; o.right = e; o.top = e; o.bottom = -e; o.near = 0.01 * d; o.far = d * 4; this.soleil.shadow.normalBias = d * 0.0006; this.soleil.shadow.bias = -0.0004; o.updateProjectionMatrix() }
    this.soleil.target.position.copy(this.ctrl.target)
    this.soleil.position.copy(this.ctrl.target).add(new THREE.Vector3(-0.55, 1.25, 0.35).multiplyScalar(d))
    if (this.pt && !this.vol && this.active) this.survoler(this.viser(this.pt))
    if (bouge || this.sale) this.reveiller()
    this.rendu.render(this.monde, this.cam)
    this.placerEtiquettes()
  }
  detruire() { this.mort = true; this.obs.disconnect(); this.ctrl.dispose(); this.rendu.dispose(); this.rendu.domElement.remove(); this.couche.replaceChildren() }
}
