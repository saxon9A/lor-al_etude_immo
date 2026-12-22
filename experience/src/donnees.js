import { versXZ } from './projection.js'

export const FAMILLES = ['Sièges et bureaux', 'Usines', 'Recherche & Innovation', 'Logistique', 'Boutiques, instituts et formation', 'Autres']
export const COURT = { 'Sièges et bureaux': 'Sièges et bureaux', Usines: 'Usines', 'Recherche & Innovation': 'Recherche', Logistique: 'Logistique', 'Boutiques, instituts et formation': 'Boutiques et formation', Autres: 'Autres' }
export const PIGMENTS = {
  jour: ['#C2185B', '#2F5FD0', '#7A4FCF', '#0E8F7E', '#D9730D', '#8B8494'],
  nuit: ['#E0487F', '#4F83F0', '#9470E4', '#169E8C', '#D4771C', '#8D8599'],
}
export const nb = (n) => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')

const IDF = /\b(75|77|78|91|92|93|94|95)\d{3}\b/
const propre = (v) => (v || '').replace(/-Sur-/g, '-sur-').replace(/-Le-/g, '-le-').replace(/-La-/g, '-la-').replace(/-De-/g, '-de-')

export function preparer(brut, reperes) {
  const sites = brut.sites.map((s, i) => {
    const c = reperes.corrections[s.id]
    const lat = c ? c.lat : s.lat, lon = c ? c.lon : s.lon
    const xz = lat == null ? null : versXZ(lat, lon)
    return {
      ...s, i, lat, lon, xz, ville: propre(s.ville), fam: FAMILLES.indexOf(s.famille),
      idf: s.pays === 'France' && IDF.test(s.adresse || ''),
      sorti: /Cédé|Quitté/.test(s.statut || ''), projet: s.statut === 'Projet',
      approx: !!c || /approximatif|Commune/i.test(s.precision_geocodage || ''),
      correction: c?.raison,
    }
  })
  for (const s of sites) {
    const d = brut.dossiers_baux.find((x) => x.site === s.id && x.statut === 'Occupé')
    s.nom = d ? d.immeuble.replace(/ \(.*/, '').replace(/ \/ .*/, '') : null
  }
  const parId = Object.fromEntries(sites.map((s) => [s.id, s]))
  const trajets = brut.historique.map((h) => {
    const t = reperes.trajets.find((x) => h.site.startsWith(x.site)) || {}
    const vers = t.vers ? parId[t.vers] : null
    const de = t.de ? versXZ(...t.de) : null
    const km = de && vers?.xz ? distance(t.de, [vers.lat, vers.lon]) : null
    return { ...h, court: t.court || h.site, arriveeCourt: t.arrivee_court, vers, de, km }
  }).sort((a, b) => (a.depart || 9999) - (b.depart || 9999))
  const marche = brut.marche.map((m) => ({ ...m, xz: versXZ(...reperes.villes_marche[m.ville]) })).sort((a, b) => b.loyer - a.loyer)
  const liens = brut.liens_bnp.map((l) => ({ ...l, s: parId[l.site] })).sort((a, b) => b.surface_m2 - a.surface_m2)
  const pays = {}
  for (const s of sites) (pays[s.pays] ||= []).push(s)
  return { ...brut, sites, parId, trajets, marche, liens, pays, communes: null }
}

function distance([a, b], [c, d]) {
  const r = Math.PI / 180, h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export const occupeSurface = (s) => s.surface_m2 && !s.sorti
export const liensDe = (t) => (t || '').match(/https?:\/\/[^\s;]+/g) || []
export const hote = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
