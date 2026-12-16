import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

// Installeren, offline klaar en nieuwe versies. Dit bestand wordt meteen bij het starten geladen:
// Android meldt 'beforeinstallprompt' soms al voordat het scherm er staat.

const DISMISSED = 'spaans-leren:installatie-verborgen';
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let dismissed = false;
try { dismissed = localStorage.getItem(DISMISSED) === '1'; } catch { /* dan tonen we hem gewoon */ }

let state = { installed: standalone(), isIos, isTouch: window.matchMedia('(pointer: coarse)').matches, canPrompt: false, dismissed, updateReady: false, offlineReady: false };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

let prompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; set({ canPrompt: true }); });
window.addEventListener('appinstalled', () => { prompt = null; set({ installed: true, canPrompt: false }); });

const update = registerSW({
  onNeedRefresh: () => set({ updateReady: true }),
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    navigator.serviceWorker.ready.then((r) => {
      set({ offlineReady: true });
      if (navigator.onLine) r.active?.postMessage({ type: 'REPAIR' });
    });
    // Een geïnstalleerde app blijft vaak dagen open staan: bij terugkeer kijken of er een nieuwe versie is.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) registration.update().catch(() => {}); });
  },
});

export const pwa = {
  async install() {
    if (!prompt) return;
    const p = prompt;
    prompt = null; // mag maar één keer gebruikt worden
    set({ canPrompt: false });
    await p.prompt();
    if ((await p.userChoice).outcome === 'accepted') set({ installed: true });
  },
  dismiss() {
    try { localStorage.setItem(DISMISSED, '1'); } catch { /* alleen voor nu verborgen */ }
    set({ dismissed: true });
  },
  update: () => update(true),
};

export const usePwa = () => ({ ...useSyncExternalStore(subscribe, () => state), ...pwa });
