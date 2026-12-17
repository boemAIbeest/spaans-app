import { useEffect, useRef } from 'react';

// Weet of je met Tab door het scherm loopt. Alleen dan horen Spatie en Enter bij de knop met de focusrand;
// na een muisklik of tik blijven ze gewoon sneltoetsen van de oefening.
let byKeyboard = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key === 'Tab') byKeyboard = true; }, true);
  // Alleen een echte tik telt: framer-motion stuurt bij Enter op een knop zelf ook een 'pointerdown'.
  window.addEventListener('pointerdown', (e) => { if (e.isTrusted) byKeyboard = false; }, true);
}

/** Naam van de toets: 'Space', 'Shift+Space', 'Enter', 'ArrowLeft', '1' of een kleine letter. */
export function keyName(e) {
  if (e.key === ' ') return e.shiftKey ? 'Shift+Space' : 'Space';
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}

const FIELD = 'input, textarea, select, [contenteditable="true"]';
const CONTROL = 'button, a, [role="switch"], [role="tab"]';

/**
 * Sneltoetsen voor een oefenscherm: { Space, 'Shift+Space', Enter, 1, ArrowRight, r, ... }.
 * Tijdens typen werken alleen Enter en Ctrl+Spatie (met Shift erbij: traag). Staat er een venster open, dan niets.
 */
export function useKeys(handlers) {
  const ref = useRef(handlers);
  useEffect(() => { ref.current = handlers; });
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.altKey) return;
      const name = keyName(e);
      const space = e.key === ' ';
      if (e.ctrlKey && !space) return;
      if (document.querySelector('dialog[open]')) return;
      const field = e.target.closest?.(FIELD);
      if (field && !(space && e.ctrlKey) && !(name === 'Enter' && field.matches('input'))) return;
      if ((space || name === 'Enter') && !e.ctrlKey && byKeyboard && e.target.closest?.(CONTROL)) return;
      const handler = ref.current[name];
      if (!handler) return;
      e.preventDefault();
      // Anders zou de spatiebalk ook de laatst aangeklikte knop nog eens indrukken.
      if (space && !field) document.activeElement?.blur?.();
      handler();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const GUARD_MS = 250;

/**
 * Vaste toetsen van elke oefening. Spatie: opnieuw horen, Shift+Spatie: traag, 1-9: kiezen, Enter: controleren of doorgaan.
 * Na een Enter blijft die toets even geblokkeerd, zodat je de uitleg niet per ongeluk overslaat.
 */
export function useExerciseKeys({ replay, slow, choose, enter }) {
  const last = useRef(0);
  const digits = choose ? Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, () => choose(i)])) : {};
  useKeys({
    ...digits,
    ...(replay && { Space: replay }),
    ...(slow && { 'Shift+Space': slow }),
    ...(enter && { Enter: () => {
      const now = performance.now();
      if (now - last.current < GUARD_MS) return;
      last.current = now;
      enter();
    } }),
  });
}
