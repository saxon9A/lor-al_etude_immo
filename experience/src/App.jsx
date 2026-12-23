import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Scene } from './Scene.js'
import { Carte } from './carte/Carte.js'
import Outils from './carte/Outils.jsx'
import { COURT, FAMILLES, PIGMENTS, nb, occupeSurface, preparer } from './donnees.js'
import { AN0, AN1 } from './dispositions.js'
import { Fiche, Recherche, Sources, Segment, Ligne } from './panneaux.jsx'
import Icone from './icones.jsx'

const ETAPES = [['empreinte', 'Empreinte'], ['activites', 'Activités'], ['surfaces', 'Surfaces'], ['baux', 'Baux'], ['mouvements', 'Mouvements'], ['marche', 'Marché'], ['bnp', 'BNP Paribas']]
const DEFAUT = { zone: 'europe', pays: null, par: 'activite', groupe: null, type: 'bureaux', annee: 2026, tout: false, trajet: null, ville: null, volet: 'liens', sujet: 0, famille: null }
const surCarte = (v) => ['empreinte', 'mouvements', 'marche'].includes(v.etape) || (v.etape === 'bnp' && v.volet === 'sujets')
const lire = (c) => { try { return localStorage.getItem(c) } catch { return null } }
const ecrire = (c, v) => { try { localStorage.setItem(c, v) } catch { /* sans stockage */ } }

export default function App() {
  const [D, setD] = useState(null)
  const [erreur, setErreur] = useState(null)
  useEffect(() => {
    Promise.all(['/api/donnees', '/api/reperes'].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json() })))
      .then(([d, r]) => setD(preparer(d, r))).catch((e) => setErreur(String(e.message)))
  }, [])
  if (erreur) return <p className="attente">Les données n'ont pas pu être chargées ({erreur}). Vérifiez que le serveur est lancé, puis rechargez la page.</p>
  if (!D) return <p className="attente">Mise en place de la maquette…</p>
  return <Experience D={D} />
}

function Experience({ D }) {
  const depart = ETAPES.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'empreinte'
  const [v, setV] = useState({ ...DEFAUT, etape: depart })
  const [site, setSite] = useState(null)
  const [survol, setSurvol] = useState(null)
  const [ouvert, setOuvert] = useState(null)
  const [theme, setTheme] = useState(lire('loreal-theme') || 'nuit')
  const [resultat, setResultat] = useState({})
  const [avis, setAvis] = useState(null)
  const [mode, setMode] = useState(surCarte(v) ? 'carte' : 'scene')
  const [camera, setCamera] = useState({ cap: 0, photo: null, loin: true })
  const [reglages, setReglages] = useState({ relief: true, aerien: false, transports: true })
  const plan = useRef(null), couchePlan = useRef(null), carte = useRef(null)
  const toile = useRef(null), couche = useRef(null), scene = useRef(null), vRef = useRef(v), modeRef = useRef(mode)
  vRef.current = v
  const maj = useCallback((p) => setV((a) => ({ ...a, ...p })), [])

  const agir = useCallback((q) => {
    if (q.vide) { setSite(null); return }
    if (q.site) { setSite(q.site); return }
    if (q.trajet != null) maj({ trajet: q.trajet })
    if (q.ville) setV((a) => ({ ...a, ville: a.ville === q.ville ? null : q.ville }))
    if (q.annee) maj({ annee: q.annee })
    if (q.groupe) setV((a) => ({ ...a, groupe: a.groupe === q.groupe ? null : q.groupe }))
    if (q.pays) { setSite(null); setV((a) => (a.pays === q.pays ? a : { ...a, pays: q.pays, zone: null })) }
  }, [maj])

  useEffect(() => {
    const essai = (f) => { try { return f() } catch (e) { console.error(e); setAvis("Votre navigateur n'affiche pas la 3D. La recherche et les fiches restent disponibles.") } }
    const m = essai(() => new Carte(plan.current, couchePlan.current, D, { agir, survol: setSurvol, camera: setCamera, fond: (ok) => setAvis(ok ? null : 'Le fond de carte détaillé ne répond pas. Les pays et les sites restent affichés.') }, { theme }))
    const s = essai(() => new Scene(toile.current, couche.current, D, { agir, survol: setSurvol }))
    s?.changerTheme(theme)
    carte.current = m; scene.current = s
    if (location.search.includes('test')) Object.assign(window, { __scene: s, __carte: m })
    return () => { m?.detruire(); s?.detruire() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [D, agir])
  useEffect(() => { document.documentElement.dataset.theme = theme; ecrire('loreal-theme', theme); scene.current?.changerTheme(theme); carte.current?.changerTheme(theme) }, [theme])
  useEffect(() => {
    history.replaceState(null, '', '#' + v.etape)
    setSurvol(null)
    const m = carte.current, s = scene.current
    if (surCarte(v)) {
      const venait = modeRef.current === 'scene' && s?.active
      m?.montrer(v)
      modeRef.current = 'carte'; setResultat({})
      if (venait) { s.versEcran(m.ecran()); const t = setTimeout(() => modeRef.current === 'carte' && setMode('carte'), 700); return () => clearTimeout(t) }
      setMode('carte')
    } else {
      const px = modeRef.current === 'carte' && m?.active ? m.ecran() : null
      m?.quitter()
      modeRef.current = 'scene'; setMode('scene')
      if (s) setResultat(s.montrer(v, px))
    }
  }, [v])
  useEffect(() => { if (surCarte(vRef.current)) { scene.current?.choisir(null); carte.current?.choisir(site, true) } else { carte.current?.choisir(null); scene.current?.choisir(site) } }, [site, v.etape, v.volet])
  const regler = (p) => { setReglages((a) => ({ ...a, ...p })); carte.current?.regler(p) }

  const aller = useCallback((d) => {
    const i = ETAPES.findIndex(([k]) => k === vRef.current.etape) + d
    if (i < 0 || i >= ETAPES.length) return
    setSite(null); setV({ ...DEFAUT, etape: ETAPES[i][0] })
  }, [])
  const etape = (k) => { setSite(null); setV({ ...DEFAUT, etape: k }) }
  useEffect(() => {
    const f = (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return
      if (e.key === 'ArrowRight') aller(1)
      else if (e.key === 'ArrowLeft') aller(-1)
      else if (e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); setOuvert('recherche') }
      else if (e.key === 'Escape') { if (ouvert) setOuvert(null); else if (site) setSite(null); else maj({ pays: null, zone: vRef.current.zone || 'europe', groupe: null, trajet: null, ville: null, famille: null }) }
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [aller, ouvert, site, maj])

  const i = ETAPES.findIndex(([k]) => k === v.etape)
  const s = site && D.parId[site]
  const familles = v.etape === 'empreinte' || (v.etape === 'activites' && v.par !== 'activite') ? [0, 1, 2, 3, 4]
    : v.etape === 'surfaces' && v.type !== 'bureaux' ? [1, 3]
      : v.etape === 'baux' ? [...new Set((resultat.vus || []).map((x) => x.fam))].sort() : []
  return (
    <div className={'app' + (s ? ' fichee' : '')}>
      <div className={'plan' + (mode === 'carte' ? '' : ' cache')} aria-hidden="true"><div ref={plan} className="fond" /></div>
      <div ref={toile} className={'toile' + (mode === 'scene' ? '' : ' cache')} aria-hidden="true" />
      <div className="fondu" aria-hidden="true" />
      <div ref={couchePlan} className="couche" aria-hidden="true" />
      <div ref={couche} className="couche" aria-hidden="true" />
      {avis && <p className="avis" role="status">{avis}</p>}
      {mode === 'carte' && <Outils camera={camera} reglages={reglages} regler={regler} zoomer={(d) => carte.current?.zoomer(d)} nord={() => carte.current?.nord()} recadrer={() => { setSite(null); carte.current?.recadrer() }} decale={!!site} />}

      <header>
        <button className="marque" onClick={() => etape('empreinte')}>L'Oréal en Europe<span>étude immobilière</span></button>
        <nav aria-label="Outils">
          <button className="outil large" onClick={() => setOuvert('recherche')}><Icone nom="chercher" />Rechercher un site</button>
          <button className="outil" aria-label="Sources et limites" title="Sources et limites" onClick={() => setOuvert('sources')}><Icone nom="infos" /></button>
          <button className="outil" aria-label={theme === 'jour' ? 'Passer en mode nuit' : 'Passer en mode jour'} title="Jour ou nuit" onClick={() => setTheme(theme === 'jour' ? 'nuit' : 'jour')}><Icone nom={theme === 'jour' ? 'lune' : 'soleil'} /></button>
          <button className="outil bureau" aria-label="Plein écran" title="Plein écran" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Icone nom="ecran" /></button>
        </nav>
      </header>

      <main key={v.etape} className="recit">
        <Recit D={D} v={v} maj={maj} setSite={setSite} resultat={resultat} />
      </main>

      {familles.length > 1 && (
        <div className="legende" role="group" aria-label="Filtrer par activité">
          {familles.map((k) => {
            const f = FAMILLES[k]
            const actif = v.famille === k, cliquable = v.etape === 'empreinte'
            const C = cliquable ? 'button' : 'span'
            return <C key={f} className={'cle' + (v.famille != null && !actif ? ' eteint' : '')} {...(cliquable ? { onClick: () => maj({ famille: actif ? null : k }), 'aria-pressed': actif } : {})}><i style={{ background: PIGMENTS[theme][k] }} />{COURT[f]}</C>
          })}
        </div>
      )}

      <footer>
        <button className="fleche" onClick={() => aller(-1)} disabled={i === 0} aria-label="Étape précédente"><Icone nom="precedent" /></button>
        <ol className="rail" style={{ '--p': i / (ETAPES.length - 1) }}>
          {ETAPES.map(([k, t], n) => <li key={k}><button aria-label={t} className={n === i ? 'ici' : n < i ? 'vu' : ''} aria-current={n === i ? 'step' : undefined} onClick={() => etape(k)}><i /><span>{t}</span></button></li>)}
        </ol>
        <button className="fleche plein" onClick={() => aller(1)} disabled={i === ETAPES.length - 1} aria-label="Étape suivante"><Icone nom="suivant" /></button>
      </footer>

      {s && <Fiche s={s} D={D} theme={theme} fermer={() => setSite(null)} voirCarte={surCarte(v) ? null : () => setV({ ...DEFAUT, etape: 'empreinte' })} />}
      {ouvert === 'recherche' && <Recherche D={D} theme={theme} fermer={() => setOuvert(null)} choisir={(q) => {
        setOuvert(null)
        if (q.pays) { setSite(null); setV({ ...DEFAUT, etape: 'empreinte', zone: null, pays: q.pays }) } else { setV({ ...DEFAUT, etape: 'empreinte' }); setSite(q.s.id) }
      }} />}
      {ouvert === 'sources' && <Sources D={D} fermer={() => setOuvert(null)} />}
      {survol && (survol.groupe || !s || survol.site?.id !== s.id) && <Bulle q={survol} D={D} />}
    </div>
  )
}

function Groupe({ b }) {
  const v = {}; b.ss.forEach((s) => { const n = s.ville.replace(/ \(.*/, ''); v[n] = (v[n] || 0) + 1 })
  const n = Object.entries(v).sort((a, c) => c[1] - a[1]).map((q) => q[0])
  return <><b>{b.n} sites</b><span>{n.slice(0, 3).join(', ')}{n.length > 3 ? ` et ${n.length - 3} autre${n.length > 4 ? 's' : ''} ville${n.length > 4 ? 's' : ''}` : ''}</span>
    <span className="detail">{b.f.map((k, i) => k > 0 && <i key={i}><em style={{ background: b.teintes[i] }} />{COURT[FAMILLES[i]]}<strong>{k}</strong></i>)}</span></>
}
function Bulle({ q, D }) {
  const g = Math.min(q.x + 16, innerWidth - 270)
  return (
    <div className="bulle" style={{ left: g, top: Math.min(q.y + 16, innerHeight - 90) }}>
      {q.groupe ? <Groupe b={q.groupe} />
        : q.site ? <><b>{q.site.nom ? `${q.site.nom}, ${q.site.ville}` : q.site.ville}</b><span>{q.site.type}{q.etage && q.site.surface_m2 ? `, ${nb(q.site.surface_m2)} m²` : ''}</span></>
        : q.ville ? <><b>{q.ville}</b><span>{D.marche.find((m) => m.ville === q.ville).publie}</span></>
          : <><b>{q.pays}</b><span>{D.pays[q.pays].length} site{D.pays[q.pays].length > 1 ? 's' : ''}, cliquer pour s'approcher</span></>}
    </div>
  )
}

function Recit({ D, v, maj, setSite, resultat }) {
  const c = useMemo(() => {
    const S = D.sites, bur = S.filter((s) => s.fam === 0 && occupeSurface(s))
    return {
      total: S.length, pays: Object.keys(D.pays).length, fr: D.pays.France.length, idf: S.filter((s) => s.idf).length,
      fam: FAMILLES.map((f, k) => S.filter((s) => s.fam === k).length),
      bur: bur.length, burM: bur.reduce((a, s) => a + s.surface_m2, 0), lev: bur.filter((s) => s.ville === 'Levallois-Perret').reduce((a, s) => a + s.surface_m2, 0),
      publ: S.filter((s) => s.echeance_nature === 'Publiée').length, doc: S.filter((s) => s.echeance_nature === 'Documentée').length, usu: S.filter((s) => s.echeance_nature === 'Usuelle').length,
      liensM: D.liens.reduce((a, l) => a + l.surface_m2, 0),
    }
  }, [D])

  if (v.etape === 'empreinte') {
    if (v.pays) return <Pays D={D} pays={v.pays} retour={() => maj({ pays: null, zone: 'europe' })} setSite={setSite} />
    return <>
      <h1>{c.total} sites, dont {c.idf} autour de Paris</h1>
      <p>{matchMedia('(hover: none)').matches ? 'Touchez' : 'Survolez'} une bulle pour voir ses sites un par un, cliquez sur son anneau pour vous approcher. {c.pays} pays, dont la France avec {c.fr} sites.</p>
      <Segment nom="Cadrage" val={v.zone} choix={[['europe', 'Europe'], ['france', 'France'], ['idf', 'Paris']]} sur={(zone) => maj({ zone })} />
    </>
  }
  if (v.etape === 'activites') return <>
    <h1>{c.fam[0]} sièges et bureaux, {c.fam[1]} usines, {c.fam[3]} sites logistiques</h1>
    <p>{v.groupe ? `${v.groupe} : ${resultat.liste?.length ?? ''} sites. Cliquez sur une goutte pour ouvrir sa fiche.` : 'Changez le regroupement pour lire les mêmes sites autrement. Cliquez sur un nom pour l’isoler.'}</p>
    <Segment nom="Regrouper par" val={v.par} choix={[['activite', 'Activité'], ['pays', 'Pays'], ['verification', 'Vérification']]} sur={(par) => maj({ par, groupe: null })} />
    {v.groupe && <button className="retour" onClick={() => maj({ groupe: null })}><Icone nom="precedent" t={16} />Tous les groupes</button>}
  </>
  if (v.etape === 'surfaces') return <>
    <h1>{v.type === 'bureaux' ? <>Levallois réunit {nb(c.lev)} m² de bureaux</> : <>La logistique se compte en dizaines de milliers de m²</>}</h1>
    <p>{v.type === 'bureaux' ? `${c.bur} sièges et bureaux ont une surface connue, soit ${nb(c.burM)} m² au total.` : 'Sites logistiques et usine dont la surface est connue. Les teintes pâles sont des projets ou des sites à vérifier.'}</p>
    <p className="repere"><i />Un étage représente 1 000 m²</p>
    <Segment nom="Type d'immeuble" val={v.type} choix={[['bureaux', 'Bureaux'], ['industrie', 'Logistique et usine']]} sur={(type) => maj({ type })} />
  </>
  if (v.etape === 'baux') return <Baux D={D} v={v} maj={maj} setSite={setSite} c={c} liste={resultat.liste || []} />
  if (v.etape === 'mouvements') return <Mouvements D={D} v={v} maj={maj} setSite={setSite} />
  if (v.etape === 'marche') {
    const m = D.marche.find((q) => q.ville === v.ville), a = D.marche[0], z = D.marche[D.marche.length - 1]
    const ici = m && D.sites.filter((s) => s.pays === m.pays && s.fam === 0 && !s.sorti)
    return <>
      <h1>{m ? <>{m.ville} : {nb(m.loyer)} € par m² et par an</> : <>Le m² coûte {Math.round(a.loyer / z.loyer)} fois plus à {a.ville} qu'à {z.ville}</>}</h1>
      <p>{m ? `Loyer prime de bureaux, ${m.date}. L'Oréal a ${ici.length} siège${ici.length > 1 ? 's ou bureaux recensés' : ' ou bureau recensé'} dans ce pays.` : 'Loyers prime de bureaux publiés par BNP Paribas Real Estate. Cliquez sur une ville.'}</p>
      {m && <button className="retour" onClick={() => maj({ ville: null })}><Icone nom="precedent" t={16} />Toutes les villes</button>}
      <p className="note">Prix des meilleurs immeubles du marché, pas les loyers payés par L'Oréal. Dates : T3 2025 à S1 2026.</p>
    </>
  }
  const sujets = [
    { t: 'Levallois, 68 000 m²', d: 'Deux baux signés en 2014. L’échéance déduite tombe vers 2026 pour So Ouest Plaza, entre 2026 et 2029 pour Ecowest. Aucun renouvellement n’est publié.', q: 'Ces baux ont-ils déjà été renégociés ?', s: 'S023' },
    { t: 'Kering Beauté et Creed', d: 'Acquisition finalisée le 31 mars 2026. Seul le site d’Ury est identifié. La liste des autres locaux n’est pas publiée.', q: 'Quels bureaux et ateliers rejoignent le groupe ?', s: 'S049' },
    { t: 'Des sièges durables en 2030', d: 'Le groupe veut installer tous ses sièges dans des bâtiments durables d’ici 2030. Bucarest a déménagé en 2025 dans ce cadre.', q: 'Quels sièges ne répondent pas encore à cet objectif ?', s: 'S088' },
  ]
  return <>
    <h1>{v.volet === 'liens' ? <>BNP Paribas est lié à quatre immeubles de L'Oréal</> : <>Trois sujets à ouvrir avec L'Oréal</>}</h1>
    {v.volet === 'liens' && <p>Promoteur, propriétaire ou gérant, à un moment de leur histoire. Ensemble : {nb(c.liensM)} m² occupés par L'Oréal.</p>}
    <Segment nom="Volet" val={v.volet} choix={[['liens', 'Les liens'], ['sujets', 'Les sujets']]} sur={(volet) => { setSite(null); maj({ volet }) }} />
    {v.volet === 'liens'
      ? <ul className="liste">{D.liens.map((l) => <Ligne key={l.site} t={l.immeuble} d={l.role} sur={() => setSite(l.site)} />)}</ul>
      : <div className="accord">{sujets.map((q, k) => <section key={q.t} className={k === v.sujet ? 'ouvert' : ''}>
        <button aria-expanded={k === v.sujet} onClick={() => maj({ sujet: k })}>{q.t}</button>
        {k === v.sujet && <div><p>{q.d}</p><p className="question">{q.q}</p><button className="retour" onClick={() => setSite(q.s)}>Ouvrir la fiche<Icone nom="suivant" t={16} /></button></div>}
      </section>)}</div>}
  </>
}

function Pays({ D, pays, retour, setSite }) {
  const S = D.pays[pays], m = D.marche.find((q) => q.pays === pays), r = D.regles_baux.find((q) => q.pays === pays)
  const f = D.finances.find((q) => q.pays.split(' / ')[0] === pays && q.ca && !/non publié/.test(q.ca) && !/consolidé/.test(q.entite))
  const tete = [...S].sort((a, b) => a.priorite - b.priorite || a.fam - b.fam)
  return <>
    <button className="retour" onClick={retour}><Icone nom="precedent" t={16} />Toute l'Europe</button>
    <h1>{pays}, {S.length} site{S.length > 1 ? 's' : ''}</h1>
    <dl className="faits">
      {f && <div><dt>Chiffre d'affaires {f.exercice}</dt><dd>{f.ca}<small>{f.entite}</small></dd></div>}
      {r && typeof r.bureaux === 'number' && <div><dt>Durée usuelle d'un bail de bureaux</dt><dd>{r.bureaux} ans{/Hypothèse/.test(r.source || '') && <small>hypothèse de travail</small>}</dd></div>}
      {m && <div><dt>Loyer prime, {m.ville}</dt><dd>{nb(m.loyer)} €/m²/an<small>{m.date}</small></dd></div>}
    </dl>
    <ul className="liste">{tete.slice(0, 3).map((s) => <Ligne key={s.id} t={s.nom || s.ville} d={s.nom ? `${s.type}, ${s.ville}` : s.type} sur={() => setSite(s.id)} />)}</ul>
    {S.length > 3 && <p className="note">Et {S.length - 3} autres sur la carte ou dans la recherche.</p>}
  </>
}

function Baux({ D, v, maj, setSite, c, liste }) {
  const [joue, setJoue] = useState(false)
  useEffect(() => {
    if (!joue) return
    const t = setTimeout(() => { if (v.annee >= AN1) setJoue(false); else maj({ annee: v.annee + 1 }) }, 900)
    return () => clearTimeout(t)
  }, [joue, v.annee, maj])
  return <>
    <h1>{c.publ} échéances publiées, {c.doc} déduites d'un bail connu</h1>
    <p>Faites glisser l'année. Plus la goutte est vive, plus la date est sûre.</p>
    <div className="annee">
      <button className="jouer" aria-label={joue ? 'Mettre en pause' : 'Faire défiler les années'} onClick={() => { if (!joue && v.annee >= AN1) maj({ annee: AN0 }); setJoue(!joue) }}><Icone nom={joue ? 'pause' : 'jouer'} /></button>
      <input type="range" min={AN0} max={AN1} value={v.annee} aria-label="Année d'échéance" style={{ '--v': (v.annee - AN0) / (AN1 - AN0) }} onChange={(e) => { setJoue(false); maj({ annee: +e.target.value }) }} />
      <output>{v.annee}</output>
    </div>
    <ul className="liste courte">
      {liste.slice(0, 5).map((s) => <Ligne key={s.id} t={s.nom ? `${s.nom}, ${s.ville}` : s.ville} d={{ 'Publiée': 'date publiée', 'Documentée': 'déduite d’un bail connu', Usuelle: 'durée usuelle du pays' }[s.echeance_nature]} sur={() => setSite(s.id)} />)}
      {!liste.length && <li className="vide">Aucune échéance cette année-là.</li>}
      {liste.length > 5 && <li className="vide">Et {liste.length - 5} autres dans la colonne.</li>}
    </ul>
    <label className="bascule"><input type="checkbox" checked={v.tout} onChange={(e) => maj({ tout: e.target.checked })} /><i />Ajouter les {c.usu} estimations par durée usuelle</label>
  </>
}

function Mouvements({ D, v, maj, setSite }) {
  const t = v.trajet != null ? D.trajets[v.trajet] : null, n = D.trajets.length
  if (!t) return <>
    <h1>{n} départs documentés depuis 2014</h1>
    <p>Quand la durée est publiée, L'Oréal est resté de 4 à plus de 20 ans. Suivez chaque trajet, du plus ancien au plus récent.</p>
    <button className="action" onClick={() => maj({ trajet: 0 })}><Icone nom="jouer" t={18} />Suivre les trajets</button>
  </>
  return <>
    <button className="retour" onClick={() => maj({ trajet: null })}><Icone nom="precedent" t={16} />Tous les départs</button>
    <h1>{t.court}{t.arriveeCourt && <> vers {t.arriveeCourt}</>}</h1>
    <dl className="faits">
      <div><dt>Départ</dt><dd>{t.depart || 'Date non publiée'}</dd></div>
      <div><dt>Durée sur place</dt><dd>{(t.duree_texte || 'Non publiée').replace(/ \(adresse.*/, '')}</dd></div>
      {t.km != null && <div><dt>Distance à vol d'oiseau</dt><dd>environ {Math.max(1, Math.round(t.km))} km</dd></div>}
    </dl>
    <p>{t.type}.</p>
    {t.approx && <p className="note">Le point de départ est placé au quartier, pas à l'adresse.</p>}
    <div className="pas">
      <button className="fleche" aria-label="Trajet précédent" disabled={v.trajet === 0} onClick={() => { setSite(null); maj({ trajet: v.trajet - 1 }) }}><Icone nom="precedent" /></button>
      <span>{v.trajet + 1} sur {n}</span>
      <button className="fleche" aria-label="Trajet suivant" disabled={v.trajet === n - 1} onClick={() => { setSite(null); maj({ trajet: v.trajet + 1 }) }}><Icone nom="suivant" /></button>
      {t.vers && <button className="retour" onClick={() => setSite(t.vers.id)}>Fiche d'arrivée<Icone nom="suivant" t={16} /></button>}
    </div>
  </>
}
