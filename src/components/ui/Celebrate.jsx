import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';

const COLORS = ['bg-mark', 'bg-accent', 'bg-warn', 'bg-good'];
const spread = (a, b) => a + Math.random() * (b - a);

/** Eén keer bedacht per viering: elk stukje schiet weg, remt af en dwarrelt omlaag. */
const makePieces = (count, power) => Array.from({ length: count }, (_, i) => {
  const angle = -Math.PI / 2 + spread(-1.15, 1.15);
  const reach = spread(0.45, 1) * power;
  return { i, x: Math.cos(angle) * reach, up: Math.sin(angle) * reach, turn: spread(-260, 260), time: spread(1.1, 1.7), size: spread(6, 11), color: COLORS[i % COLORS.length], shape: i % 3 === 0 ? 'rounded-full' : 'rounded-[2px]' };
});

/**
 * Korte viering: een gloed en wat confetti vanaf de plek waar dit onderdeel staat. Houdt niets tegen en ruimt zichzelf op.
 * Wie verminderde beweging aan heeft staan, ziet niets. De tekst op het scherm vertelt altijd al wat er gelukt is.
 */
export default function Celebrate({ count = 26, power = 190 }) {
  const calm = useReducedMotion();
  const spot = useRef(null);
  const [burst, setBurst] = useState(null); // { x, y, pieces }
  useEffect(() => {
    if (calm) return undefined;
    // Even wachten: de lade of het eindscherm veert dan net op zijn plek.
    const begin = setTimeout(() => {
      const at = spot.current?.getBoundingClientRect();
      if (at) setBurst({ x: at.left, y: at.top, pieces: makePieces(count, power) });
    }, 260);
    const end = setTimeout(() => setBurst(null), 2400);
    return () => { clearTimeout(begin); clearTimeout(end); };
  }, [calm, count, power]);
  return (
    <>
      <span ref={spot} className="pointer-events-none absolute top-1/2 left-1/2" aria-hidden />
      {burst && createPortal(
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
          <div className="absolute" style={{ left: burst.x, top: burst.y }}>
            <motion.span className="absolute -top-16 -left-16 size-32 rounded-full bg-warn blur-2xl" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 1.5, 1.9], opacity: [0, 0.35, 0] }} transition={{ duration: 1.1, ease: 'easeOut' }} />
            {burst.pieces.map((p) => (
              <motion.span key={p.i} className={`absolute ${p.shape} ${p.color}`} style={{ width: p.size, height: p.size }}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                animate={{ x: [0, p.x * 0.85, p.x], y: [0, p.up, p.up + 150], rotate: p.turn, scale: 1, opacity: [1, 1, 0] }}
                transition={{ duration: p.time, times: [0, 0.35, 1], ease: ['easeOut', 'easeIn'], rotate: { duration: p.time }, scale: { duration: 0.2 } }} />
            ))}
          </div>
        </div>, document.body)}
    </>
  );
}
