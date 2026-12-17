import { flushSync } from 'react-dom';

const CHARS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'];

/** Zet een teken op de plek van de cursor. Focus en cursor blijven waar ze waren, dus het toetsenbord blijft open. */
export function insertAt(el, char, setText) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  flushSync(() => setText(el.value.slice(0, start) + char + el.value.slice(end)));
  el.focus({ preventScroll: true });
  el.setSelectionRange(start + char.length, start + char.length);
}

/** Spaanse tekens onder een tekstveld, altijd allemaal zichtbaar op één rij, zo breed als toetsen op een telefoontoetsenbord. */
export default function AccentBar({ onInsert }) {
  return (
    <div className="mt-2 grid grid-cols-9 gap-1 py-1 sm:flex sm:flex-wrap sm:gap-1.5" role="group" aria-label="Speciale tekens">
      {CHARS.map((c) => (
        // mousedown tegenhouden zodat het tekstveld de focus houdt
        <button key={c} type="button" lang="es" className="btn-plain min-h-12 min-w-0 px-0 sm:w-12 font-display text-xl" aria-label={`Voeg ${c} in`} onMouseDown={(e) => e.preventDefault()} onClick={() => onInsert(c)}>{c}</button>
      ))}
    </div>
  );
}
