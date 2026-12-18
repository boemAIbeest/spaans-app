import { useMemo, useState } from 'react';
import { BriefcaseBusiness, ChevronDown, Clock, CloudSun, HandHeart, HeartPulse, Hourglass, House, Lock, Play, ShoppingBag, Sparkles, Sunrise, TrainFront, TriangleAlert, Users, Utensils } from 'lucide-react';
import Heatmap from './Heatmap.jsx';
import Collapse from '../ui/Collapse.jsx';
import ProgressRing from '../ui/ProgressRing.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { spanishOf } from '../Practice/PracticeRun.jsx';
import { Loading } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { dashboardStats, LEVEL_TAG, moduleProgress } from '../../lib/stats.js';
import { useProgress } from '../../hooks/useProgress.js';

// Eén herkenbaar beeld per thema, op volgorde van de modules.
const THEMES = [HandHeart, Clock, Utensils, Users, Sunrise, House, TrainFront, ShoppingBag, CloudSun, HeartPulse, BriefcaseBusiness, Hourglass];
const TAG = LEVEL_TAG.beginner;
const pct = (x) => Math.round(x * 100);

/** Stil tegelmotief in de hoek van de hoofdkaart, zoals een azulejo. */
function Azulejo({ className = '' }) {
  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="4" width="112" height="112" rx="6" />
      <circle cx="60" cy="60" r="16" />
      {[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a} 60 60)`} d="M60 44C50 30 50 16 60 6 70 16 70 30 60 44Z" />)}
      {[45, 135, 225, 315].map((a) => <path key={a} transform={`rotate(${a} 60 60)`} d="M60 40V22M53 28h14" />)}
      {[[4, 4], [116, 4], [4, 116], [116, 116]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="14" />)}
    </svg>
  );
}

function ModuleCard({ entry, module, items }) {
  const stats = module && !module.error ? moduleProgress(module, items) : null;
  const Icon = THEMES[entry.order - 1] ?? Sparkles;
  const Tag = entry.isUnlocked ? TactileButton : 'div';
  return (
    <Tag href={entry.isUnlocked ? `#/beginner/${entry.slug}/woorden` : undefined}
      className={`panel flex flex-col p-5 ${entry.isUnlocked ? 'transition-colors hover:border-control' : 'opacity-60'}`}>
      <div className="flex items-start gap-4">
        <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Icon className="size-6" strokeWidth={1.8} aria-hidden />
          <span className="absolute -top-1.5 -left-1.5 grid size-6 place-items-center rounded-full border border-line bg-surface font-mono text-xs font-bold text-ink">{entry.order}</span>
        </span>
        <div className="min-w-0 flex-1 self-center">
          <h3 className="font-display text-xl leading-snug font-semibold text-balance">{entry.title}</h3>
          <p className="mt-1"><span className="chip bg-accent-soft font-mono text-xs text-accent" title="Niveau volgens het Europees Referentiekader">{TAG}</span></p>
        </div>
        {stats ? (
          <ProgressRing value={stats.value} size={56} stroke={6} track="text-sunken" color="text-mark" label={`${stats.learned} van ${stats.total} geleerd`}>
            <span className="font-mono text-xs font-semibold">{pct(stats.value)}%</span>
          </ProgressRing>
        ) : !entry.isUnlocked && <Lock className="mt-2 size-5" aria-label="Vergrendeld" />}
      </div>
      <p className="mt-3 text-muted">{entry.description}</p>
      <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-sm font-medium text-accent"><span className="sr-only">Grammatica: </span>{entry.grammarFocus}</p>
      <div className="mt-auto pt-4 text-sm">
        {stats && (
          <p className="text-muted">
            <span className="font-mono">{stats.learned}</span> van <span className="font-mono">{stats.total}</span> geleerd
            {stats.struggles > 0 && <span className="text-warn">, <span className="font-mono">{stats.struggles}</span> {stats.struggles === 1 ? 'struikelblok' : 'struikelblokken'}</span>}
          </p>
        )}
        {module?.error && <p className="text-bad">{module.error}</p>}
        {entry.status !== 'ready' && <p className="mt-1 text-muted">Deze module wordt nog uitgebreid.</p>}
      </div>
    </Tag>
  );
}

function ModuleGrid({ index, modules, items }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
      {index.map((entry) => <ModuleCard key={entry.moduleId} entry={entry} module={modules[entry.moduleId]} items={items} />)}
    </div>
  );
}

/** Wat steeds misgaat. De app houdt dat zelf bij; je kunt het hier meteen apart oefenen. */
function StruggleCard({ count, top }) {
  return (
    <section className="panel flex min-w-0 flex-col p-5 max-lg:order-2 sm:p-6" aria-labelledby="struikel-title">
      <h2 id="struikel-title" className="flex items-center gap-2 text-xl font-semibold">
        <TriangleAlert className={`size-5 shrink-0 ${count ? 'text-warn' : 'text-muted'}`} aria-hidden /> Jouw struikelblokken ({count})
      </h2>
      {count > 0 ? (<>
        <p className="mt-2 text-muted">Deze gaan vaak mis. Je oefent ze eerst in een makkelijkere vorm.</p>
        <ul className="mt-3 space-y-2">{top.map((t) => <li key={t.id} lang="es" className="es truncate rounded-xl bg-sunken px-3 py-2">{spanishOf(t)}</li>)}</ul>
        <div className="mt-auto pt-4"><TactileButton href="#/beginner/struikelblokken" className="btn-plain"><Play className="size-5 fill-current" aria-hidden /> Oefen nu</TactileButton></div>
      </>) : (
        <p className="mt-2 text-muted">Nog geen struikelblokken. Gaat iets een paar keer mis, dan zie je het hier en kun je het apart oefenen.</p>
      )}
    </section>
  );
}

const PARTS = [['mastered', 'Beheerst', 'bg-mark'], ['learning', 'Aan het leren', 'bg-accent'], ['struggle', 'Struikelblok', 'bg-warn'], ['new', 'Nieuw', 'bg-sunken']];
const TYPE_LABELS = [['words', 'Woorden'], ['flashcards', 'Flitskaarten'], ['sentences', 'Zinnen'], ['dialogues', 'Dialoogregels']];

/** Hoe ver je bent: alles in Beginner, verdeeld naar hoe goed je het kent. */
function MasteryCard({ mastery, types }) {
  const summary = PARTS.map(([k, name]) => `${name} ${mastery[k]}`).join(', ');
  return (
    <section className="panel p-5 max-lg:order-4 sm:p-6" aria-labelledby="total-title">
      <h2 id="total-title" className="text-xl font-semibold">Jouw voortgang in Beginner</h2>
      <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-sunken" role="img" aria-label={`${summary}, van ${mastery.total}.`}>
        {PARTS.filter(([k]) => mastery[k] > 0).map(([k, , color]) => <div key={k} className={color} style={{ flexGrow: mastery[k] }} />)}
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-4">
        {PARTS.map(([k, name, color]) => (
          <div key={k} className="flex items-center gap-2.5">
            <span className={`size-3 shrink-0 rounded-sm ${color} ${k === 'new' ? 'border border-control' : ''}`} aria-hidden />
            <dt className="text-muted">{name}</dt>
            <dd className="ml-auto font-mono font-semibold sm:ml-0">{mastery[k]}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-4 text-sm text-muted">
        {TYPE_LABELS.map(([k, name]) => (
          <div key={k} className="flex gap-1.5"><dt>{name}</dt><dd><span className="font-mono text-ink">{types[k].learned}</span> / <span className="font-mono">{types[k].total}</span> geleerd</dd></div>
        ))}
      </dl>
    </section>
  );
}

/** Alleen de modules, voor de knop in de balk onderaan. */
export function ModuleList({ index }) {
  const { items } = useProgress();
  const { data: modules } = useLoad(() => loadAllModules(index), 'all');
  if (!modules) return <Loading />;
  return <><h1 className="mb-5 text-3xl font-semibold sm:text-4xl">Leerpad</h1><ModuleGrid index={index} modules={modules} items={items} /></>;
}

const greeting = (hour = new Date().getHours()) => (hour < 6 ? 'Buenas noches' : hour < 14 ? 'Buenos días' : hour < 21 ? 'Buenas tardes' : 'Buenas noches');

function Stat({ value, label, prefix }) {
  return (
    <div>
      <dd className="font-mono text-2xl font-semibold">{prefix && <span className="font-sans text-base font-medium text-cream/85">{prefix} </span>}{value}</dd>
      <dt className="text-sm text-cream/85">{label}</dt>
    </div>
  );
}

export default function BeginnerHub({ index }) {
  const [limits, setLimits] = useState(false);
  const { state, last, settings, set } = useProgress();
  const { data: modules } = useLoad(() => loadAllModules(index), 'all');
  const loaded = useMemo(() => (modules ? index.filter((m) => m.isUnlocked).map((m) => modules[m.moduleId]).filter((m) => !m.error) : []), [modules, index]);
  const stats = useMemo(() => dashboardStats(state, loaded, Date.now()), [state, loaded]);

  if (!modules) return <Loading />;
  const lastEntry = last && index.find((m) => m.slug === last.slug && m.isUnlocked);
  const started = Object.keys(state.items).length > 0 || Object.keys(state.activity).length > 0;
  const { left, today } = stats;
  const finished = !left && today > 0;
  const onwards = lastEntry && (
    <TactileButton href={`#/beginner/${lastEntry.slug}/${last.tab}`} className={left ? 'btn min-h-14 border border-cream/40 hover:bg-cream/10' : 'btn-primary min-h-14 px-7 text-lg'}>
      <span className="truncate">Verder met {lastEntry.title}</span>
    </TactileButton>
  );

  return (
    <>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 max-lg:contents sm:gap-5 lg:col-span-2">
        <section className="dark relative isolate [&_*:focus-visible]:outline-cream flex-1 overflow-hidden rounded-[1.75rem] bg-forest p-6 text-cream shadow-card max-lg:order-1 sm:p-9" aria-labelledby="daily-title">
          <Azulejo className="pointer-events-none absolute -right-14 -bottom-14 -z-10 w-56 text-cream/10 sm:w-80" />
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-cream/85">Dagelijkse training</p>
                <h1 id="daily-title" lang="es" className="mt-1 font-display text-4xl leading-tight font-semibold sm:text-5xl">{started ? greeting() : '¡Hola!'}</h1>
              </div>
              <ProgressRing value={finished ? 1 : today + left ? today / (today + left) : 0} size={104} stroke={9} label={finished ? 'Klaar voor vandaag' : `Vandaag ${today} gedaan, nog ${left} te gaan`}>
                <p className="font-mono text-3xl leading-none font-semibold">{left || today}</p>
                <p className="mt-1 text-xs text-cream/85">{left ? 'te gaan' : 'gedaan'}</p>
              </ProgressRing>
            </div>
            <p className="mt-3 max-w-prose text-cream/85">
              {left ? (started ? 'Je sessie van vandaag staat klaar: woorden, luisteren en zinnen door elkaar.' : 'Begin met je eerste sessie: woorden en zinnen uit module 1.')
                : 'Je bent klaar voor vandaag. Open een nieuwe module of verhoog je daglimiet om door te gaan.'}
            </p>
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t border-cream/20 pt-5">
              {left > 0 && <Stat prefix="ca." value={stats.estimatedMinutes} label={stats.estimatedMinutes === 1 ? 'minuut' : 'minuten'} />}
              <Stat value={stats.dueCount} label="om te herhalen" />
              <Stat value={stats.newCount} label="nieuw" />
            </dl>
            {stats.dueLeft > 0 && <p className="mt-3 text-sm text-cream/85">Na deze sessie staan er nog {stats.dueLeft} klaar.</p>}
            <div className="mt-auto flex flex-col gap-3 pt-6 sm:flex-row sm:flex-wrap">
              {left > 0 && <TactileButton href="#/beginner/oefenen" className="btn-primary min-h-14 px-7 text-lg"><Play className="size-5 fill-current" aria-hidden /> Start sessie</TactileButton>}
              {onwards}
            </div>
            <div className="mt-2">
              <button type="button" aria-expanded={limits} onClick={() => setLimits(!limits)} className="inline-flex min-h-12 items-center gap-1.5 font-medium text-cream/85 hover:text-cream">
                Daglimiet aanpassen <ChevronDown className={`size-4 transition-transform ${limits ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              <Collapse open={limits} className="flex flex-wrap gap-4 pt-1">
                {[['newCards', 'Nieuwe woorden en flitskaarten', [0, 5, 10, 15, 20, 30]], ['newSentences', 'Nieuwe zinnen en dialoogregels', [0, 3, 5, 8, 10, 15]]].map(([key, label, options]) => (
                  <label key={key} className="text-sm text-cream/85">{label}
                    <select className="field mt-1 block w-28 text-base" value={settings[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>
                      {[...new Set([...options, settings[key]])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                ))}
              </Collapse>
            </div>
          </div>
        </section>

        <MasteryCard mastery={stats.mastery} types={stats.types} />
        </div>
        <div className="flex flex-col gap-4 max-lg:contents sm:gap-5">
          <StruggleCard count={stats.struggles.count} top={stats.struggles.top2} />
          <Heatmap className="max-lg:order-3" />
        </div>
      </div>

      <h2 className="mt-12 mb-5 text-3xl font-semibold">Leerpad</h2>
      <ModuleGrid index={index} modules={modules} items={state.items} />
    </>
  );
}
