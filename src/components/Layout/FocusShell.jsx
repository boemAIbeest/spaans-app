import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import Collapse from '../ui/Collapse.jsx';
import ProgressRing from '../ui/ProgressRing.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { RatePicker, Toggle, VoicePicker } from '../ui.jsx';
import { useProgress } from '../../hooks/useProgress.js';
import { closeSession } from '../../lib/route.js';

const iconButton = 'grid size-12 shrink-0 place-items-center rounded-full transition-colors hover:bg-sunken';

/**
 * Focusmodus: alleen een sluitkruis, een voortgangsbalk met teller en de oefening zelf.
 * `pos` is de hoeveelste oefening je doet (vanaf 1), `done` hoeveel er af zijn. Snelheid en stem zitten achter het schuifjes-knopje.
 * Verandert `step`, dan begint het scherm weer bovenaan.
 */
export default function FocusShell({ label, pos, done = pos - 1, total, step = pos, closeHref, autoplay = false, voice = true, options, children }) {
  const [open, setOpen] = useState(false);
  const { settings, set } = useProgress();
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  return (
    <div className="flex min-h-dvh flex-col">
      <h1 className="sr-only">{label}</h1>
      <header className="sticky top-0 z-20 bg-bg pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-2 py-2 sm:px-4">
          <TactileButton href={closeHref} className={iconButton} aria-label="Stop met oefenen" onClick={closeHref ? undefined : closeSession}><X className="size-6" aria-hidden /></TactileButton>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Voortgang van deze sessie" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
            <motion.div className="h-full rounded-full bg-brand" initial={false} animate={{ width: `${total ? (done / total) * 100 : 0}%` }} transition={{ ...SPRING, stiffness: 140 }} />
          </div>
          <p className="min-w-12 text-center text-sm font-semibold text-muted tabular-nums" aria-live="polite">{Math.min(Math.max(pos, 1), total)} / {total}</p>
          <TactileButton className={`${iconButton} ${open ? 'bg-brand-soft text-brand' : ''}`} aria-label="Snelheid en stem" aria-expanded={open} data-eigen-toets onClick={() => setOpen(!open)}><SlidersHorizontal className="size-5" aria-hidden /></TactileButton>
        </div>
        <div className="mx-auto max-w-3xl px-4">
          <Collapse open={open} className="grid gap-3 pb-4 sm:grid-cols-2">
            <RatePicker />
            {voice && <VoicePicker />}
            {autoplay && <Toggle checked={settings.autoplay} onChange={(v) => set({ autoplay: v })}>Audio automatisch</Toggle>}
            {options}
          </Collapse>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">{children}</div>
    </div>
  );
}

/** De oefening zelf: in het midden van het scherm. */
export const Stage = ({ className = '', ...props }) => <div className={`my-auto w-full py-3 ${className}`} {...props} />;

/** Vaste plek voor de knoppen: onderaan, waar je duim is. */
export const ThumbZone = ({ className = '', children }) => (
  <div className={`sticky bottom-0 z-10 -mx-4 bg-linear-to-t from-bg from-80% to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] ${className}`}>{children}</div>
);

/** Afsluiting van een sessie. */
export function SessionDone({ title = '¡Muy bien!', score = 1, children, actions }) {
  return (
    <Stage className="text-center">
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING} className="flex flex-col items-center">
        <ProgressRing value={score} label={`${Math.round(score * 100)} procent`} size={120} stroke={9} track="text-sunken" color="text-good">
          <Check className="mx-auto size-12 text-good" aria-hidden />
        </ProgressRing>
        <h2 lang="es" className="mt-6 text-4xl font-semibold">{title}</h2>
        <div className="mx-auto mt-3 w-full max-w-prose text-lg text-muted" role="status">{children}</div>
        <div className="mt-8 flex w-full max-w-sm flex-col gap-3">{actions}</div>
      </motion.div>
    </Stage>
  );
}

/** Startscherm van een oefening binnen een module: kort instellen, dan beginnen. */
export function SetupPanel({ icon: Icon, title, text, children, action }) {
  return (
    <section className="panel mx-auto max-w-xl p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Icon className="size-7" aria-hidden /></span>
        <div><h2 className="text-2xl font-semibold">{title}</h2></div>
      </div>
      <p className="mt-4 text-muted">{text}</p>
      {children && <div className="mt-6 space-y-4">{children}</div>}
      {action && <div className="mt-7">{action}</div>}
    </section>
  );
}

/** Keuzelijst met een zichtbaar label erboven. */
export const Choice = ({ label, value, onChange, options }) => (
  <label className="block">
    <span className="text-sm font-semibold text-muted">{label}</span>
    <select className="field mt-1 w-full" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  </label>
);
