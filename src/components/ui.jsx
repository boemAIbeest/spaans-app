import { motion } from 'framer-motion';
import { Check, LoaderCircle, Sparkles, Sprout, TriangleAlert, Volume2 } from 'lucide-react';
import AnimatedTabs from './ui/AnimatedTabs.jsx';
import AudioWaveform from './ui/AudioWaveform.jsx';
import TactileButton from './ui/TactileButton.jsx';
import { SPRING } from './ui/motion.js';
import { RANDOM, RATES, useAudioPlayer } from '../hooks/useAudioPlayer.js';
import { statusOf, useProgress } from '../hooks/useProgress.js';
import { splitArticle } from '../lib/text.js';
import { eligibleVoices, voiceLabel } from '../lib/voices.js';

export { useKeys } from '../hooks/useKeys.js';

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

export function Bar({ label, learned, total, thin = false, tone = 'bg-mark' }) {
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

const ARTICLE = { m: 'bg-accent-soft text-accent', v: 'bg-brand-soft text-brand' };

/** Spaanse tekst met het lidwoord in een pil: blauw = mannelijk, terracotta = vrouwelijk. */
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
export function VoiceNotice({ ids, floating = false, className = 'text-center text-sm' }) {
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
  return <p className={`min-h-5 text-muted ${className}`} role="status">{text}</p>;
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

const STATUS = {
  new: ['Nieuw', 'bg-sunken text-ink', Sparkles],
  learning: ['Aan het leren', 'bg-accent-soft text-accent', Sprout],
  mastered: ['Beheerst', 'bg-good-soft text-good', Check],
  struggle: ['Struikelblok', 'bg-bad-soft text-bad', TriangleAlert],
};
/** Filter op leerstatus, voor een keuzelijst. */
export const STATUS_OPTIONS = [['all', 'Alles'], ...Object.entries(STATUS).map(([id, [label]]) => [id, label])];

/** Hoe ver je met een onderdeel bent. De app bepaalt dat zelf uit je antwoorden. */
export function StatusBadge({ id, items }) {
  const [label, style, Icon] = STATUS[statusOf(items, id)] ?? STATUS.new;
  return <span className={`chip whitespace-nowrap ${style}`}><Icon className="size-4 shrink-0" aria-hidden /> {label}</span>;
}

export const RATE_LABEL = (r) => `${r.toLocaleString('nl-NL', { minimumFractionDigits: r === 1 || r === 0.7 ? 1 : 2 })}×`;

export function RatePicker({ rates = RATES }) {
  const { setRate } = useAudioPlayer();
  const { rate } = useProgress().settings;
  return <AnimatedTabs label="Afspeelsnelheid" options={rates.map((r) => ({ id: r, label: RATE_LABEL(r) }))} value={rate} onChange={setRate} className="font-mono tabular-nums" />;
}

export function Toggle({ checked, onChange, children }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex min-h-12 items-center gap-3 text-left font-medium">
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${checked ? 'justify-end bg-brand' : 'bg-control'}`}>
        <motion.span layout transition={SPRING} className="size-5 rounded-full bg-surface shadow" />
      </span>
      {children}
    </button>
  );
}

/** Toetshint. Staat alleen op apparaten met een toetsenbord en muis. */
export const Key = ({ children }) => <kbd className="hidden rounded-md border border-current/40 px-1.5 font-mono text-xs leading-5 font-medium keys:inline">{children}</kbd>;

