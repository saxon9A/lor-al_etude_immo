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
  plus: <path d="M12 5v14M5 12h14" />,
  moins: <path d="M5 12h14" />,
  relief: <path d="M12 3 4 7.500v9L12 21l8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" />,
  photo: <><rect x="3.500" y="5" width="17" height="14" rx="2.500" /><path d="m4 16 4.500-4.500 4 4 2.500-2.500 5 4.500M15.500 9.200v.01" /></>,
  train: <><rect x="6" y="3.500" width="12" height="13" rx="3" /><path d="M6 11h12M9.500 14v.01M14.500 14v.01M9 16.500 7 20.500M15 16.500l2 4" /></>,
  maison: <path d="M4 11.500 12 5l8 6.500M6.500 10v9.500h11V10" />,
  lieu: <><path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z" /><circle cx="12" cy="10" r="2.300" /></>,
  oeil: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="2.800" /></>,
  ecran: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
}
export default function Icone({ nom, t = 20 }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{T[nom]}</svg>
}
