import { useEffect, useMemo, useRef, useState } from 'react'
import { PIGMENTS, hote, liensDe, nb } from './donnees.js'
import Icone from './icones.jsx'

export function Segment({ nom, val, choix, sur }) {
  return <div className="segment" role="group" aria-label={nom}>{choix.map(([k, t]) => <button key={k} aria-pressed={val === k} onClick={() => sur(k)}>{t}</button>)}</div>
}
export function Ligne({ t, d, sur, couleur }) {
  return <li><button className="ligne" onClick={sur}>{couleur && <i style={{ background: couleur }} />}<span><b>{t}</b><small>{d}</small></span><Icone nom="suivant" t={16} /></button></li>
}
function Liens({ textes }) {
  const l = [...new Set(textes.flatMap(liensDe))]
  if (!l.length) return null
  return <ul className="liens">{l.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{hote(u)}</a></li>)}</ul>
}

const NATURE = { 'Publiée': 'Date publiée', 'Documentée': 'Déduite d’un bail connu', Usuelle: 'Estimée par la durée usuelle du pays' }

export function Fiche({ s, D, theme, fermer, voirCarte }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollTo(0, 0) }, [s])
  const d = D.dossiers_baux.find((x) => x.site === s.id && x.statut === 'Occupé'), b = s.bail
  const lien = D.liens.find((x) => x.site === s.id)
  const m = D.marche.find((x) => s.ville.startsWith(x.ville)) || (s.idf && s.fam === 0 ? D.marche.find((x) => x.ville === 'Paris') : null)
  const faits = [
    ['Surface', s.surface],
    ['Effectif', s.effectif && !/non publié/.test(s.effectif) ? s.effectif : null],
    ['Propriétaire', d && !/^(—|Non publié)/.test(d.proprietaire || '—') ? d.proprietaire : null],
    ['Arrivée', d && d.entree !== '—' ? d.entree : b?.entree || s.annee_installation],
  ].filter((x) => x[1])
  return (
    <aside className="fiche" ref={ref} aria-label={`Fiche ${s.ville}`}>
      <button className="outil croix" aria-label="Fermer la fiche" onClick={fermer}><Icone nom="fermer" /></button>
      <p className="famille"><i style={{ background: PIGMENTS[theme][s.fam] }} />{s.type}</p>
      <h2>{s.nom || s.ville}</h2>
      <p className="adresse">{s.adresse || `${s.ville}, ${s.pays}`}</p>
      <div className="actions">
        {voirCarte && s.lat != null && <button className="retour" onClick={voirCarte}><Icone nom="lieu" t={17} />Voir sur la carte</button>}
        {s.lat != null && !s.approx && <a className="retour" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.lat},${s.lon}`}><Icone nom="oeil" t={17} />Voir la rue</a>}
      </div>
      {b?.echeance_texte && b.annee_echeance && <div className="echeance"><span>Fin de bail</span><strong>{b.echeance_texte.replace(/ \((estimée|publiée)\)/, '').replace(/ [–-] estimation/, '').replace(/ \(estimation\)/, '')}</strong><small>{NATURE[s.echeance_nature]}</small></div>}
      {faits.length > 0 && <dl className="faits">{faits.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
      {lien && <div className="encart"><b>Lien avec BNP Paribas</b><p>{lien.role}. {lien.faits}.</p></div>}
      {b && <details><summary>Le bail en détail</summary>
        {b.occupation && <p>{b.occupation}</p>}{b.methode && <p>{b.methode}</p>}
        {b.options_sortie && !/Non publié/.test(b.options_sortie) && <p>Sorties possibles : {b.options_sortie}</p>}
        <p>Fiabilité de l'information : {(b.fiabilite || 'non évaluée').toLowerCase()}.</p></details>}
      {(s.signaux || m) && <details><summary>Le contexte</summary>{s.signaux && <p>{s.signaux}</p>}{m && <p>Loyer prime à {m.ville} : {nb(m.loyer)} €/m²/an ({m.date}). Ce n'est pas le loyer payé par L'Oréal.</p>}</details>}
      <details><summary>Vérification : {(s.verification || 'non renseignée').toLowerCase()}</summary>
        {s.note_verification && <p>{s.note_verification}</p>}{s.correction && <p>{s.correction}</p>}
        {s.approx && !s.correction && <p>Position approximative sur la carte.</p>}{!s.approx && s.lat != null && <p>L'immeuble allumé est le bâtiment le plus proche de l'adresse, selon OpenStreetMap. Le cercle marque 500 m autour.</p>}{s.date_source && <p>Source la plus récente : {s.date_source}.</p>}</details>
      <details><summary>Sources</summary><Liens textes={[s.source, b?.source, d?.source, lien?.source]} />{s.source && !liensDe(s.source).length && <p>{s.source}</p>}</details>
    </aside>
  )
}

function Fenetre({ titre, fermer, children, classe = '' }) {
  const ref = useRef(null)
  useEffect(() => { const avant = document.activeElement; ref.current?.showModal(); return () => avant?.focus?.() }, [])
  return <dialog ref={ref} className={'fenetre ' + classe} aria-label={titre} onCancel={(e) => { e.preventDefault(); fermer() }} onClick={(e) => e.target === ref.current && fermer()}><div className="corps">{children}</div></dialog>
}

const plat = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function Recherche({ D, theme, fermer, choisir }) {
  const [q, setQ] = useState(''), [k, setK] = useState(0), liste = useRef(null)
  const idx = useMemo(() => D.sites.map((s) => ({ s, t: plat([s.nom, s.ville, s.pays, s.type, s.description, s.adresse, s.id].join(' ')) })), [D])
  const r = useMemo(() => {
    const mots = plat(q).split(/\s+/).filter(Boolean)
    const p = Object.keys(D.pays).filter((x) => mots.length === 1 && plat(x).startsWith(mots[0])).map((pays) => ({ pays }))
    const s = idx.filter((x) => mots.every((m) => x.t.includes(m))).sort((a, b) => a.s.priorite - b.s.priorite || a.s.pays.localeCompare(b.s.pays, 'fr') || a.s.ville.localeCompare(b.s.ville, 'fr'))
    return [...p, ...s.map((x) => ({ s: x.s, idf: x.s.idf }))]
  }, [q, idx, D])
  useEffect(() => { liste.current?.querySelector('[data-ici=true]')?.scrollIntoView({ block: 'nearest' }) }, [k])
  return <Fenetre titre="Rechercher un site" fermer={fermer} classe="recherche">
    <div className="champ"><Icone nom="chercher" /><input autoFocus value={q} placeholder="Ville, pays, activité, adresse" aria-label="Rechercher" onChange={(e) => { setQ(e.target.value); setK(0) }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setK(Math.min(k + 1, r.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setK(Math.max(0, k - 1)) } else if (e.key === 'Enter' && r[k]) choisir(r[k]) }} />
      <button className="outil" aria-label="Fermer la recherche" onClick={fermer}><Icone nom="fermer" /></button></div>
    <ul className="resultats" ref={liste}>
      {r.map((x, n) => <li key={x.pays || x.s.id}><button data-ici={n === k} onClick={() => choisir(x)}>
        <i style={{ background: x.s ? PIGMENTS[theme][x.s.fam] : 'transparent' }} /><b>{x.pays || x.s.nom || x.s.ville}</b><span>{x.pays ? `${D.pays[x.pays].length} sites` : `${x.s.type}, ${(x.s.adresse || x.s.ville).replace(/ \d{5} .*/, '')}${x.s.pays === 'France' ? ', ' + x.s.ville : ', ' + x.s.pays}`}</span></button></li>)}
      {!r.length && <li className="vide">Aucun site ne correspond. Essayez une ville ou un pays.</li>}
    </ul>
  </Fenetre>
}

export function Sources({ D, fermer }) {
  const v = D.sites.filter((s) => s.verification === 'Vérifié').length
  return <Fenetre titre="Sources et limites" fermer={fermer}>
    <button className="outil croix" aria-label="Fermer" onClick={fermer}><Icone nom="fermer" /></button>
    <h2>Sources et limites</h2>
    <p>Toutes les données sont publiques : registres d'entreprises, publications de L'Oréal, communiqués, presse immobilière. {v} sites sur {D.sites.length} sont vérifiés. Chaque fiche cite ses sources.</p>
    <h3>Ce que cette étude ne fait pas</h3>
    <p>Elle décrit. Elle ne note aucun site et ne prédit aucun déménagement.</p>
    <h3>Échéances de bail</h3>
    <p>« Publiée » : la date ou la durée est annoncée. « Déduite d'un bail connu » : le bail est documenté, la fin est calculée. « Durée usuelle » : seule la pratique du pays est appliquée à la date d'arrivée.</p>
    <h3>Surfaces</h3>
    <p>Une fourchette est représentée par sa borne basse. Les surfaces partielles ne sont pas dessinées.</p>
    <h3>Positions</h3>
    <p>De loin, les sites proches se regroupent dans une bulle, placée au milieu d'eux. En zoomant, chaque site rejoint son adresse. L'immeuble allumé est le bâtiment le plus proche de cette adresse : il peut différer de l'immeuble réellement occupé. Quand OpenStreetMap ne connaît pas la hauteur d'un bâtiment, il apparaît presque plat. Certains points de départ des trajets sont placés au quartier.</p>
    <h3>Loyers de marché</h3>
    <Liens textes={D.marche.map((m) => m.source)} />
    <h3>Ce qu'il reste à compléter</h3>
    <ul className="puces">{D.a_completer.map((x) => <li key={x.point}>{x.point}</li>)}</ul>
    <p className="note">Fonds de carte : OpenStreetMap (OpenFreeMap, OpenMapTiles), photos aériennes IGN (France), PNOA scne.es (Espagne), Beeldmateriaal.nl (Pays-Bas), swisstopo (Suisse), basemap.at (Autriche), GUGiK (Pologne), Geobasis NRW (Rhénanie-du-Nord-Westphalie), image satellite Sentinel-2 cloudless par EOX (Copernicus 2016 et 2017) ailleurs, contours Natural Earth. Données importées le {new Date(D.source.importe_le).toLocaleDateString('fr-FR')}.</p>
  </Fenetre>
}
