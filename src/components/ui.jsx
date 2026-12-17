import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, LoaderCircle, TriangleAlert, Volume2 } from 'lucide-react';
import AnimatedTabs from './ui/AnimatedTabs.jsx';
import AudioWaveform from './ui/AudioWaveform.jsx';
import TactileButton from './ui/TactileButton.jsx';
import { SPRING } from './ui/motion.js';
import { RANDOM, RATES, useAudioPlayer } from '../hooks/useAudioPlayer.js';
import { progress, statusOf, useProgress } from '../hooks/useProgress.js';
import { GRADES, previewIntervals } from '../lib/srs.js';
import { splitArticle } from '../lib/text.js';
import { eligibleVoices, voiceLabel } from '../lib/voices.js';

export const Loading = () => (
  <p className="flex items-center justify-center gap-3 py-24 text-muted" role="status">
    <LoaderCircle className="size-5 animate-spin" aria-hidden /> Even laden
  </p>
);

export const ErrorMessage = ({ children }) => (
  <div className="panel mx-auto my-12 max-w-xl p-6" role="alert">
    <h1 className="flex items-center gap-2 text-xl font-bold"><TriangleAlert className="size-5 text-warn" aria-hidden /> Dit kan niet worden geladen</h1>
    <p className="mt-2 text-muted">{children}</p>
    <TactileButton href="#/beginner" className="btn-plain mt-4">Naar het overzicht</TactileButton>
  </div>
);

export function Bar({ label, learned, total, thin = false, tone = 'bg-brand' }) {
  const pct = total ? Math.round((learned / total) * 100) : 0;
  return (
    <div>
      <div className={`flex justify-between gap-3 ${thin ? 'text-xs font-medium' : 'text-sm'}`}>
        <span>{label}</span>
        <span className="text-muted tabular-nums">{learned} / {total}</span>
      </div>
      <div className={`mt-1.5 overflow-hidden rounded-full bg-sunken ${thin ? 'h-1.5' : 'h-2'}`} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full transition-[width] duration-500 ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const ARTICLE = { m: 'bg-brand-soft text-brand', v: 'bg-accent-soft text-accent' };

/** Spaanse tekst met het lidwoord in een pil: groen = mannelijk, kastanjebruin = vrouwelijk. */
export function Spanish({ es, gender, className = '' }) {
  const [article, rest] = splitArticle(es);
  if (!article || !ARTICLE[gender]) return <span lang="es" className={className}>{es}</span>;
  return <span lang="es" className={className}><span className={`mr-0.5 inline-block rounded-full px-2.5 leading-snug ${ARTICLE[gender]}`}>{article}</span> {rest}</span>;
}

export function PlayButton({ item, label, className = 'btn-plain btn-icon' }) {
  const audio = useAudioPlayer();
  const active = audio.id === item.id && ['loading', 'playing'].includes(audio.status);
  return (
    <TactileButton className={className} aria-label={label ?? `Luister naar ${item.es}`} onClick={(e) => { e.stopPropagation(); audio.play(item); }}>
      {active ? <AudioWaveform active={audio.status === 'playing'} bars={4} className="h-5 text-brand" /> : <Volume2 className="size-5" aria-hidden />}
    </TactileButton>
  );
}

const NOTICES = {
  missing: 'Tijdelijke browser-stem (voice-over ontbreekt nog)',
  offline: 'Geen internet: je hoort de browser-stem. Opnames die je al eens hebt beluisterd, werken wel.',
  'no-voice': 'Tijdelijke browser-stem (voice-over ontbreekt nog). Let op: deze browser heeft geen Spaanse stem.',
  silent: 'Geen voice-over gevonden en deze browser kan niet voorlezen',
};

/** Subtiel label onder de speler: welke stem je hoort, of dat de voice-over nog ontbreekt. 'floating' zweeft onderaan. */
export function VoiceNotice({ ids, floating = false }) {
  const audio = useAudioPlayer();
  const mine = !ids || ids.includes(audio.id);
  const name = audio.voices.find((v) => v.voiceId === audio.voiceId)?.name;
  let text = '';
  if (mine && audio.notice) text = NOTICES[audio.notice];
  else if (mine && audio.source === 'file' && name) text = audio.otherVoice ? `Nog niet ingesproken door de gekozen stem, je hoort ${name}` : `Je hoort ${name}`;
  if (floating) {
    const show = text && audio.notice && (audio.status === 'playing' || audio.notice === 'silent');
    return (
      <div className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--nav)+1rem)] z-20 flex justify-center" role="status">
        {show && <span className="enter rounded-full bg-ink px-4 py-2 text-center text-sm text-bg">{text}</span>}
      </div>
    );
  }
  return <p className="min-h-5 text-center text-sm text-muted" role="status">{text}</p>;
}

/** Stem-kiezer. Met `item` zie je alleen de stemmen die bij die tekst passen. De keuze geldt voor de hele app. */
export function VoicePicker({ item, className = '' }) {
  const { voices } = useAudioPlayer();
  const { settings, set } = useProgress();
  const options = item ? eligibleVoices(item, voices) : voices;
  if (!voices.length) return null;
  return (
    <label className={className}>
      <span className="sr-only">Stem</span>
      <select className="field w-full" value={options.some((v) => v.voiceId === settings.voice) ? settings.voice : RANDOM} onChange={(e) => set({ voice: e.target.value })}>
        <option value={RANDOM}>Willekeurige stem (aanbevolen voor luistertraining)</option>
        {options.map((v) => <option key={v.voiceId} value={v.voiceId}>{voiceLabel(v)}</option>)}
      </select>
    </label>
  );
}

const GRADE_STYLE = {
  again: ['Opnieuw', 'bg-bad-soft text-bad'],
  hard: ['Moeilijk', 'bg-warn-soft text-warn'],
  good: ['Goed', 'bg-good-soft text-good'],
  easy: ['Makkelijk', 'bg-brand-soft text-brand'],
};

/** De vier SM-2 knoppen, met erboven wanneer het item terugkomt. onGrade krijgt 'again' | 'hard' | 'good' | 'easy'. */
export function GradeBar({ id, onGrade, compact = false, showKeys = true }) {
  const { items } = useProgress();
  const preview = previewIntervals(items[id], Date.now());
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-3" role="group" aria-label="Hoe ging het?">
      {GRADES.map((g, i) => (
        <TactileButton key={g} onClick={() => onGrade(g)}
          className={`btn flex-col gap-0.5 border border-current/15 px-1 ${compact ? 'min-h-14' : 'min-h-16'} ${GRADE_STYLE[g][1]}`}>
          <span className="text-xs font-medium tabular-nums">{preview[g]}</span>
          <span className={`flex items-center gap-2 font-bold ${compact ? 'text-sm' : 'text-sm sm:text-base'}`}>{GRADE_STYLE[g][0]} {showKeys && <Key>{i + 1}</Key>}</span>
        </TactileButton>
      ))}
    </div>
  );
}

const RATE_LABEL = (r) => `${r.toLocaleString('nl-NL', { minimumFractionDigits: r === 1 || r === 0.7 ? 1 : 2 })}×`;

export function RatePicker({ rates = RATES }) {
  const { setRate } = useAudioPlayer();
  const { rate } = useProgress().settings;
  return <AnimatedTabs label="Afspeelsnelheid" options={rates.map((r) => ({ id: r, label: RATE_LABEL(r) }))} value={rate} onChange={setRate} className="tabular-nums" />;
}

export function StatusButtons({ id, items, knownLabel = 'Ken ik', hardLabel = 'Moeilijk' }) {
  const status = statusOf(items, id);
  const base = 'btn border px-4 text-sm';
  return (
    <div className="flex gap-2">
      <TactileButton aria-pressed={status === 'learned'} onClick={() => progress.toggleStatus(id, 'learned')}
        className={`${base} ${status === 'learned' ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-sunken'}`}>
        <Check className="size-4" aria-hidden /> {knownLabel}
      </TactileButton>
      <TactileButton aria-pressed={status === 'difficult'} onClick={() => progress.toggleStatus(id, 'difficult')}
        className={`${base} ${status === 'difficult' ? 'border-warn bg-warn-soft text-warn' : 'border-line hover:bg-sunken'}`}>
        {hardLabel}
      </TactileButton>
    </div>
  );
}

export function Toggle({ checked, onChange, children }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex min-h-12 items-center gap-3 text-left font-medium">
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${checked ? 'justify-end bg-brand' : 'bg-muted/45'}`}>
        <motion.span layout transition={SPRING} className="size-5 rounded-full bg-surface shadow" />
      </span>
      {children}
    </button>
  );
}

/** Sneltoetsen voor een oefenscherm. Doet niets tijdens typen of als er een venster openstaat. */
export function useKeys(handlers) {
  const ref = useRef(handlers);
  useEffect(() => { ref.current = handlers; });
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest?.('input, textarea, select, dialog, [role="tab"], [data-eigen-toets]') || document.querySelector('dialog[open]')) return;
      if (e.key === 'Enter' && e.target.closest?.('button, a')) return; // Enter op een knop drukt gewoon die knop in
      const handler = ref.current[e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!handler) return;
      e.preventDefault();
      // Anders zou de spatiebalk ook de laatst aangeklikte knop nog eens indrukken.
      if (e.key === ' ') document.activeElement?.blur?.();
      handler();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export const Key = ({ children }) => <kbd className="hidden rounded-md border border-current/30 px-1.5 text-xs font-medium opacity-70 md:inline">{children}</kbd>;

