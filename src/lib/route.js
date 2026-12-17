import { useSyncExternalStore } from 'react';

// Adressen: #/beginner, #/beginner/oefenen, #/beginner/struikelblokken, #/beginner/modules, #/beginner/voortgang, #/beginner/<module>/<tab>
// en #/beginner/<module>/<tab>/sessie voor de focusmodus. Omdat die een eigen adres heeft, sluit de
// terugknop van de telefoon eerst de oefening en pas daarna de module.

const SESSION = 'sessie';
let opened = false; // is de focusmodus vanuit de app geopend? Dan kan sluiten via 'terug'.

const subscribe = (cb) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const [, , page, tab, extra] = hash.split('/');
  return { level: 'beginner', page: page || null, tab: tab || 'woorden', session: extra === SESSION };
}

/** Pagina's die zelf een oefensessie zijn, zonder kop en menu. */
export const PRACTICE = ['oefenen', 'struikelblokken'];

export const inSession = () => window.location.hash.endsWith(`/${SESSION}`);

export function openSession() {
  if (inSession()) return;
  opened = true;
  window.location.hash += `/${SESSION}`;
}

export function closeSession() {
  if (!inSession()) return;
  if (opened) window.history.back();
  else window.location.replace(window.location.hash.slice(0, -SESSION.length - 1));
  opened = false;
}
