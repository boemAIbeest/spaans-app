import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import Celebrate from '../ui/Celebrate.jsx';
import Collapse from '../ui/Collapse.jsx';
import ProgressRing from '../ui/ProgressRing.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { RatePicker, Toggle, VoicePicker } from '../ui.jsx';
import { useProgress } from '../../hooks/useProgress.js';
import { closeSession } from '../../lib/route.js';

const iconButton = 'grid size-12 shrink-0 place-items-center rounded-full transition-colors hover:bg-sunken';

const FooterSlot = createContext(null);

/** Zet iets in de vaste balk onderaan de focusmodus, los van de oefening die nog kan in- of uitschuiven. */
export function ShellFooter({ children }) {
  const slot = useContext(FooterSlot);
  return slot && createPortal(children, slot);
}

/** Houdt in --kb bij hoe hoog het schermtoetsenbord is, zodat de knoppen erboven blijven staan. */
function useKeyboardInset() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return undefined;
    const root = document.documentElement;
    const update = () => {
      const covered = view.scale > 1.01 ? 0 : root.clientHeight - view.height - view.offsetTop;
      root.style.setProperty('--kb', `${covered > 80 ? Math.round(covered) : 0}px`); // kleine verschillen komen van de adresbalk
    };
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
      root.style.removeProperty('--kb');
    };
  }, []);
}

/**
 * Focusmodus: alleen een sluitkruis, een voortgangsbalk met teller en de oefening zelf.
 * `pos` is de hoeveelste oefening je doet (vanaf 1), `done` hoeveel er af zijn. Snelheid en stem zitten achter het schuifjes-knopje.
 * Verandert `step`, dan begint het scherm weer bovenaan.
 */
export default function FocusShell({ label, pos, done = pos - 1, total, step = pos, closeHref, autoplay = false, voice = true, options, children }) {
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState(null);
  const { settings, set } = useProgress();
  useKeyboardInset();
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  return (
    <div className="flex min-h-dvh flex-col">
      <h1 className="sr-only">{label}</h1>
      <header className="sticky top-0 z-20 bg-bg pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-2 py-2 sm:px-4">
          <TactileButton href={closeHref} className={iconButton} aria-label="Stop met oefenen" onClick={closeHref ? undefined : closeSession}><X className="size-6" aria-hidden /></TactileButton>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line/70" role="progressbar" aria-label="Voortgang van deze sessie" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
            <motion.div className="h-full rounded-full bg-mark" initial={false} animate={{ width: `${total ? (done / total) * 100 : 0}%` }} transition={{ type: 'spring', stiffness: 150, damping: 14 }} />
          </div>
          <p className="min-w-14 text-center font-mono text-sm font-medium text-muted tabular-nums" aria-live="polite">{Math.min(Math.max(pos, 1), total)}<span aria-hidden>/</span><span className="sr-only"> van </span>{total}</p>
          <TactileButton className={`${iconButton} ${open ? 'bg-brand-soft text-brand' : ''}`} aria-label="Snelheid en stem" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal className="size-5" aria-hidden /></TactileButton>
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
      <FooterSlot value={slot}><div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">{children}</div></FooterSlot>
      <div ref={setSlot} className="sticky bottom-[var(--kb,0px)] z-20 mx-auto w-full max-w-3xl transition-[bottom] duration-200 ease-out" />
    </div>
  );
}

/** De oefening zelf: in het midden van het scherm. */
export const Stage = ({ className = '', ...props }) => <div className={`my-auto w-full py-3 ${className}`} {...props} />;

/** Vaste plek voor de knoppen: onderaan, waar je duim is. */
export const ThumbZone = ({ className = '', children }) => (
  <div className={`sticky bottom-[var(--kb,0px)] z-10 -mx-4 bg-linear-to-t from-bg from-80% to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] ${className}`}>{children}</div>
);

/** Afsluiting van een sessie. Alleen met een `score` is er echt geoefend en valt er iets te vieren. */
export function SessionDone({ title = '¡Muy bien!', score: given, children, actions }) {
  const score = given ?? 1;
  return (
    <Stage className="text-center">
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING} className="flex flex-col items-center">
        <ProgressRing value={score} label={`${Math.round(score * 100)} procent`} size={120} stroke={9} track="text-sunken" color="text-good">
          <Check className="mx-auto size-12 text-good" aria-hidden />
          {given !== undefined && <Celebrate count={34} power={230} />}
        </ProgressRing>
        <h2 lang="es" className="mt-6 text-5xl font-semibold">{title}</h2>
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
