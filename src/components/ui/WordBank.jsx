import { useEffect, useId, useRef } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { SPRING } from './motion.js';
import { Key } from '../ui.jsx';

/**
 * Zin bouwen met blokjes. tiles: [{ id, text }], value: de gekozen id's op volgorde.
 * Elk blokje schuift zichtbaar van de voorraad naar je zin en terug, en houdt altijd hetzelfde cijfer.
 */
export default function WordBank({ tiles, value, onChange, disabled = false }) {
  const scope = useId(); // anders vliegen blokjes van de vorige oefening het scherm door
  const root = useRef(null);
  const refocus = useRef(false);
  // Een blokje verhuist naar een andere plek in de pagina. Wie met Tab werkt, raakt dan anders de focus kwijt.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    (root.current.querySelector('[data-voorraad] button') ?? root.current.querySelector('button'))?.focus({ preventScroll: true });
  }, [value]);

  const tile = (t, used) => (
    <motion.button key={t.id} layoutId={`${scope}-${t.id}`} transition={SPRING} whileTap={disabled ? undefined : { scale: 0.95 }} type="button" lang="es" disabled={disabled}
      aria-label={used ? `${t.text}, haal uit je zin` : undefined}
      onClick={(e) => { refocus.current = e.detail === 0; onChange(used ? value.filter((id) => id !== t.id) : [...value, t.id]); }}
      className={`es inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-2xl px-4 text-lg ${used ? 'bg-brand-soft text-brand' : 'option'}`}>
      <Key>{tiles.indexOf(t) + 1}</Key>{t.text}
    </motion.button>
  );

  return (
    <LayoutGroup id={scope}>
      <div ref={root}>
        <div className="flex min-h-18 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-line p-2.5" aria-label="Jouw zin" role="group">
          {value.length === 0 && <span className="px-1 text-muted">Tik de blokjes in de goede volgorde.</span>}
          {value.map((id) => tile(tiles.find((t) => t.id === id), true))}
        </div>
        <div className="mt-3 flex min-h-12 flex-wrap justify-center gap-2" data-voorraad role="group" aria-label="Blokjes">
          {tiles.filter((t) => !value.includes(t.id)).map((t) => tile(t, false))}
        </div>
      </div>
    </LayoutGroup>
  );
}
