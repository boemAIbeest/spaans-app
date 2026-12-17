import { motion } from 'framer-motion';
import { SPRING } from './motion.js';

/** Ronde voortgang. `value` loopt van 0 tot 1; de inhoud staat in het midden. */
export default function ProgressRing({ value, label, size = 144, stroke = 11, track = 'text-white/15', color = 'text-cream', children }) {
  const r = (size - stroke) / 2;
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" fill="none" strokeWidth={stroke} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" className={track} />
        {clamped > 0 && <motion.circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" className={color} strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: clamped }} transition={{ ...SPRING, stiffness: 60, damping: 18 }} />}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
