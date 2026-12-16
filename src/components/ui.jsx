import { useEffect, useRef } from 'react';
import { Check, LoaderCircle, TriangleAlert, Volume2 } from 'lucide-react';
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
    <a href="#/beginner" className="btn-plain mt-4">Naar het overzicht</a>
  </div>
);

export function Bar({ label, learned, total }) {
  const pct = total ? Math.round((learned / total) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted tabular-nums">{learned} / {total}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Spaanse tekst met gekleurd lidwoord: blauw = mannelijk, roze = vrouwelijk. */
export function Spanish({ es, gender, className = '' }) {
  const [article, rest] = splitArticle(es);
  const color = gender === 'm' ? 'text-el' : gender === 'v' ? 'text-la' : '';
  if (!article || !color) return <span lang="es" className={className}>{es}</span>;
  return <span lang="es" className={className}><span className={color}>{article}</span> {rest}</span>;
}

export function PlayButton({ item, label, className = 'btn-plain btn-icon' }) {
  const audio = useAudioPlayer();
  const active = audio.id === item.id && ['loading', 'playing'].includes(audio.status);
  return (
    <button type="button" className={className} aria-label={label ?? `Luister naar ${item.es}`} onClick={(e) => { e.stopPropagation(); audio.play(item); }}>
      <Volume2 className={`size-5 ${active ? 'animate-pulse text-brand' : ''}`} aria-hidden />
    </button>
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
  again: ['Opnieuw', 'bg-la-soft text-la'],
  hard: ['Moeilijk', 'bg-warn-soft text-warn'],
  good: ['Goed', 'bg-brand-soft text-brand'],
  easy: ['Makkelijk', 'bg-el-soft text-el'],
};

/** De vier SM-2 knoppen, met per knop wanneer het item terugkomt. onGrade krijgt 'again' | 'hard' | 'good' | 'easy'. */
export function GradeBar({ id, onGrade, compact = false, showKeys = true }) {
  const { items } = useProgress();
  const preview = previewIntervals(items[id], Date.now());
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-3" role="group" aria-label="Hoe ging het?">
      {GRADES.map((g, i) => (
        <button key={g} type="button" onClick={() => onGrade(g)}
          className={`btn flex-col gap-0 px-1 hover:brightness-95 dark:hover:brightness-125 ${compact ? 'min-h-13' : 'min-h-18'} ${GRADE_STYLE[g][1]}`}>
          <span className={`flex items-center gap-2 ${compact ? 'text-sm' : 'text-sm sm:text-lg'}`}>{GRADE_STYLE[g][0]} {showKeys && <Key>{i + 1}</Key>}</span>
          <span className="text-xs font-normal sm:text-sm">{preview[g]}</span>
        </button>
      ))}
    </div>
  );
}

export function RatePicker({ rates = RATES }) {
  const { setRate } = useAudioPlayer();
  const { rate } = progress.get().settings;
  return (
    <div className="inline-flex rounded-xl bg-sunken p-1" role="group" aria-label="Afspeelsnelheid">
      {rates.map((r) => (
        <button key={r} type="button" aria-pressed={rate === r} onClick={() => setRate(r)}
          className={`min-h-12 min-w-12 rounded-lg px-2.5 md:min-h-10 text-sm font-semibold tabular-nums transition ${rate === r ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
          {r.toLocaleString('nl-NL', { minimumFractionDigits: r === 1 || r === 0.7 ? 1 : 2 })}×
        </button>
      ))}
    </div>
  );
}

export function StatusButtons({ id, items, knownLabel = 'Ken ik', hardLabel = 'Moeilijk' }) {
  const status = statusOf(items, id);
  const base = 'btn min-h-12 border px-3 text-sm';
  return (
    <div className="flex gap-2">
      <button type="button" aria-pressed={status === 'learned'} onClick={() => progress.toggleStatus(id, 'learned')}
        className={`${base} ${status === 'learned' ? 'border-brand bg-brand text-on-brand' : 'border-line hover:bg-sunken'}`}>
        <Check className="size-4" aria-hidden /> {knownLabel}
      </button>
      <button type="button" aria-pressed={status === 'difficult'} onClick={() => progress.toggleStatus(id, 'difficult')}
        className={`${base} ${status === 'difficult' ? 'border-warn bg-warn-soft text-warn' : 'border-line hover:bg-sunken'}`}>
        {hardLabel}
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, children }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex min-h-12 items-center gap-2.5 text-left font-medium">
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition ${checked ? 'bg-brand' : 'bg-line'}`}>
        <span className={`absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
      {children}
    </button>
  );
}

/** Scrolt terug naar de bovenkant van een oefening zodra `value` verandert, maar niet bij het openen. */
export function useScrollOnChange(value) {
  const ref = useRef(null);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    if (ref.current?.getBoundingClientRect().top < 0) ref.current.scrollIntoView({ block: 'start' });
  }, [value]);
  return ref;
}

/** Sneltoetsen voor een oefenscherm. Doet niets tijdens typen of als er een venster openstaat. */
export function useKeys(handlers) {
  const ref = useRef(handlers);
  useEffect(() => { ref.current = handlers; });
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest?.('input, textarea, select, summary, dialog, [role="tab"]') || document.querySelector('dialog[open]')) return;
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

export const Key = ({ children }) => <kbd className="hidden rounded border border-current/30 px-1.5 text-xs font-medium opacity-70 md:inline">{children}</kbd>;

