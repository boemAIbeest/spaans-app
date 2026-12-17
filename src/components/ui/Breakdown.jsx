import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Collapse from './Collapse.jsx';
import { SPRING, stagger, staggerItem } from './motion.js';
import { Toggle } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';

/** Zin in stukjes. Tik op een stukje en de betekenis verschijnt er als ballonnetje boven. chunks: [{ es, nl }]. */
export default function Breakdown({ id, chunks }) {
  const [active, setActive] = useState(null); // { i, centre, bottom }
  const [all, setAll] = useState(false);
  const box = useRef(null);
  const tap = (e, p, i) => {
    if (active?.i === i) return setActive(null);
    const { offsetLeft, offsetWidth, offsetTop } = e.currentTarget;
    const middle = offsetLeft + offsetWidth / 2;
    // Binnen de rand houden: het ballonnetje is hooguit 13rem breed.
    const centre = Math.min(Math.max(middle, 104), Math.max(104, box.current.clientWidth - 104));
    setActive({ i, centre, bottom: box.current.clientHeight - offsetTop + 8 });
    return player.play({ id: `${id}-deel-${i}`, es: p.es.replace(/[¿?¡!.,«»]/g, ''), audio: null });
  };
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="font-bold">Zin in stukjes</h3>
        <Toggle checked={all} onChange={(v) => { setAll(v); setActive(null); }}>Alles onder elkaar</Toggle>
      </div>
      <Collapse open={all}>
        <dl className="mt-1 divide-y divide-line">
          {chunks.map((p, i) => (
            <div key={i} className="grid grid-cols-2 gap-4 py-2.5"><dt lang="es" className="es text-lg">{p.es}</dt><dd>{p.nl}</dd></div>
          ))}
        </dl>
      </Collapse>
      <Collapse open={!all}>
        <div ref={box} className="relative pt-1">
          <motion.div variants={stagger} initial="hidden" animate="shown" className="flex flex-wrap gap-2">
            {chunks.map((p, i) => (
              <motion.button key={i} variants={staggerItem} whileTap={{ scale: 0.96 }} type="button" lang="es" aria-pressed={active?.i === i} onClick={(e) => tap(e, p, i)}
                className={`min-h-12 min-w-12 rounded-2xl px-4 text-lg font-semibold transition-colors ${active?.i === i ? 'bg-accent text-on-brand' : 'bg-sunken text-ink hover:bg-accent-soft'}`}>{p.es}</motion.button>
            ))}
          </motion.div>
          <AnimatePresence>
            {active && (
              <motion.p key={active.i} initial={{ opacity: 0, y: 6, scale: 0.95, x: '-50%' }} animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }} exit={{ opacity: 0, scale: 0.97, x: '-50%' }} transition={SPRING}
                style={{ left: active.centre, bottom: active.bottom }} className="pointer-events-none absolute z-20 w-max max-w-52 rounded-2xl bg-ink px-4 py-2 text-center font-medium text-bg shadow-float">{chunks[active.i].nl}</motion.p>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-2 text-sm text-muted">Tik op een stukje voor de betekenis.</p>
        <p className="sr-only" aria-live="polite">{active ? chunks[active.i].nl : ''}</p>
      </Collapse>
    </section>
  );
}
