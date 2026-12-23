import Icone from '../icones.jsx'

function B({ nom, titre, actif, children, ...p }) {
  return <button type="button" title={titre} aria-label={titre} aria-pressed={actif} {...p}>{children || <Icone nom={nom} t={19} />}</button>
}
export default function Outils({ camera, reglages, regler, zoomer, nord, recadrer, decale }) {
  return (
    <div className={'outils-carte' + (decale ? ' decale' : '')} role="toolbar" aria-label="Outils de la carte">
      <div>
        <B nom="plus" titre="Zoomer" onClick={() => zoomer(1)} />
        <B nom="moins" titre="Dézoomer" onClick={() => zoomer(-1)} />
        <B nom="maison" titre="Vue d'ensemble" onClick={recadrer} />
        <B titre="Remettre le nord en haut" onClick={nord}><svg width="19" height="19" viewBox="0 0 24 24" style={{ rotate: `${-camera.cap}deg` }} aria-hidden="true"><path d="M12 3l4 9H8z" fill="var(--accent)" /><path d="M12 21l4-9H8z" fill="currentColor" opacity=".45" /></svg></B>
      </div>
      <div>
        <B nom="relief" titre="Vue en relief" actif={reglages.relief} onClick={() => regler({ relief: !reglages.relief })} />
        <B nom="train" titre="Gares et métros" actif={reglages.transports} onClick={() => regler({ transports: !reglages.transports })} />
        <B nom="photo" titre="Vue aérienne" actif={reglages.aerien} onClick={() => regler({ aerien: !reglages.aerien })} />
      </div>
      {reglages.aerien && !camera.photo && !camera.loin && <p>Ici, image satellite seulement : pas de photo gratuite à la rue.</p>}
    </div>
  )
}
