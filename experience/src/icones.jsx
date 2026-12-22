const T = {
  chercher: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  fermer: <path d="M6 6l12 12M18 6 6 18" />,
  suivant: <path d="M9 5l7 7-7 7" />,
  precedent: <path d="M15 5l-7 7 7 7" />,
  jouer: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  pause: <path d="M8 5.5v13M16 5.5v13" />,
  lune: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  soleil: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.700 5.3 17 7M7 17l-1.7 1.7" /></>,
  infos: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.500M12 7.500v.01" /></>,
  ecran: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
}
export default function Icone({ nom, t = 20 }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{T[nom]}</svg>
}
