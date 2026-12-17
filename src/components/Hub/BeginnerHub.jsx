import { useMemo, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, ChevronDown, Clock, CloudSun, HandHeart, HeartPulse, Hourglass, House, Lock, Play, ShoppingBag, Sparkles, Sunrise, TrainFront, TriangleAlert, Users, Utensils } from 'lucide-react';
import Heatmap from './Heatmap.jsx';
import Collapse from '../ui/Collapse.jsx';
import Olive from '../ui/Olive.jsx';
import ProgressRing from '../ui/ProgressRing.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { spanishOf } from '../Practice/PracticeRun.jsx';
import { Bar, Loading } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { buildDailySession, buildStruggleSession } from '../../lib/session.js';
import { dayKey } from '../../lib/srs.js';
import { moduleStats, TYPES, useProgress } from '../../hooks/useProgress.js';

// Eén herkenbaar beeld per thema, op volgorde van de modules.
const THEMES = [HandHeart, Clock, Utensils, Users, Sunrise, House, TrainFront, ShoppingBag, CloudSun, HeartPulse, BriefcaseBusiness, Hourglass];

const sum = (...parts) => parts.reduce((t, x) => ({ learned: t.learned + x.learned, total: t.total + x.total }), { learned: 0, total: 0 });

function ModuleCard({ entry, module, items }) {
  const stats = module && !module.error ? moduleStats(module, items) : null;
  const done = stats && stats.total > 0 && stats.learned === stats.total;
  const Icon = THEMES[entry.order - 1] ?? Sparkles;
  const Tag = entry.isUnlocked ? TactileButton : 'div';
  return (
    <Tag href={entry.isUnlocked ? `#/beginner/${entry.slug}/woorden` : undefined}
      className={`panel flex flex-col p-5 ${entry.isUnlocked ? 'transition-colors hover:border-brand' : 'opacity-60'}`}>
      <div className="flex items-start gap-4">
        <span className={`relative grid size-14 shrink-0 place-items-center rounded-2xl ${done ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand'}`}>
          <Icon className="size-6" strokeWidth={1.8} aria-hidden />
          <span className="absolute -top-1.5 -left-1.5 grid size-6 place-items-center rounded-full border border-line bg-surface text-xs font-bold text-ink tabular-nums">{entry.order}</span>
        </span>
        <h3 className="flex-1 self-center font-display text-xl leading-snug font-semibold text-balance">{entry.title}</h3>
        {!entry.isUnlocked && <Lock className="mt-2 size-5" aria-label="Vergrendeld" />}
      </div>
      <p className="mt-3 text-muted">{entry.description}</p>
      <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-sm font-medium text-accent"><span className="sr-only">Grammatica: </span>{entry.grammarFocus}</p>
      <div className="mt-auto space-y-3 pt-5">
        {stats && (<>
          <Bar thin label="Woorden en kaarten" {...sum(stats.words, stats.flashcards)} />
          <Bar thin label={stats.dialogues.total ? 'Zinnen en dialogen' : 'Zinnen'} {...sum(stats.sentences, stats.dialogues)} tone="bg-accent" />
        </>)}
        {module?.error && <p className="text-bad">{module.error}</p>}
      </div>
      {entry.status !== 'ready' && <p className="mt-4 text-sm text-muted">Startversie, wordt nog uitgebreid</p>}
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
function StruggleCard({ count, tasks }) {
  return (
    <section className="panel flex min-w-0 flex-col p-5 sm:p-6" aria-labelledby="struikel-title">
      <h2 id="struikel-title" className="flex items-center gap-2 text-xl font-semibold"><TriangleAlert className="size-5 shrink-0 text-warn" aria-hidden /> Jouw struikelblokken ({count})</h2>
      <p className="mt-2 text-muted">Deze gaan vaak mis. Je oefent ze eerst in een makkelijkere vorm.</p>
      <ul className="mt-3 flex flex-wrap gap-2">{tasks.slice(0, 3).map((t) => <li key={t.id} lang="es" className="es max-w-full truncate rounded-full bg-sunken px-3 py-1">{spanishOf(t)}</li>)}</ul>
      <TactileButton href="#/beginner/struikelblokken" className="btn-plain mt-4 self-start"><Play className="size-5 fill-current" aria-hidden /> Oefen nu</TactileButton>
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

export default function BeginnerHub({ index }) {
  const [limits, setLimits] = useState(false);
  const { items, opened, activity, last, settings, set } = useProgress();
  const { data: modules } = useLoad(() => loadAllModules(index), 'all');
  const loaded = useMemo(() => (modules ? index.filter((m) => m.isUnlocked).map((m) => modules[m.moduleId]).filter((m) => !m.error) : []), [modules, index]);
  const totals = useMemo(() => {
    const t = Object.fromEntries(TYPES.map((k) => [k, { learned: 0, total: 0 }]));
    for (const m of loaded) {
      const s = moduleStats(m, items);
      for (const k of Object.keys(t)) { t[k].learned += s[k].learned; t[k].total += s[k].total; }
    }
    return t;
  }, [loaded, items]);
  const daily = useMemo(() => buildDailySession(loaded, items, settings, Date.now(), opened), [loaded, items, opened, settings]);
  const struggle = useMemo(() => buildStruggleSession(loaded, items, Date.now()), [loaded, items]);

  if (!modules) return <Loading />;
  const lastEntry = last && index.find((m) => m.slug === last.slug && m.isUnlocked);
  const started = Object.keys(items).length > 0 || Object.keys(activity).length > 0;

  const left = daily.tasks.length;
  const today = activity[dayKey(Date.now())] ?? 0;
  const finished = !left && today > 0;

  return (
    <>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-forest p-6 text-cream shadow-float sm:p-9 lg:col-span-2 lg:row-span-2" aria-labelledby="daily-title">
          <Olive className="pointer-events-none absolute -right-8 -bottom-10 -z-10 w-64 text-cream/8 sm:w-96" />
          <div className="flex h-full flex-col">
            <div className="flex flex-col-reverse items-center gap-6 sm:flex-row sm:justify-between">
              <div className="w-full flex-1">
                <h1 id="daily-title" lang="es" className="text-4xl leading-tight font-medium sm:text-5xl">{started ? greeting() : '¡Hola!'}</h1>
                <p className="mt-3 max-w-prose text-cream/85">
                  {left ? (started ? 'Je sessie van vandaag staat klaar: woorden, luisteren en zinnen door elkaar.' : 'Begin met je eerste sessie: woorden en zinnen uit module 1.')
                    : 'Je bent klaar voor vandaag. Open een nieuwe module of verhoog je daglimiet om door te gaan.'}
                </p>
              </div>
              <ProgressRing value={finished ? 1 : today + left ? today / (today + left) : 0} label={finished ? 'Klaar voor vandaag' : `Vandaag ${today} gedaan, nog ${left} te gaan`}>
                <p className="font-display text-5xl leading-none font-medium tabular-nums">{left || today}</p>
                <p className="mt-1 text-sm text-cream/85">{left ? 'te gaan' : 'gedaan'}</p>
              </ProgressRing>
            </div>
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 border-t border-cream/15 pt-5">
              <div className="flex items-baseline gap-2"><dt className="order-last text-cream/85">te herhalen</dt><dd className="font-display text-2xl font-medium tabular-nums">{daily.dueCount}</dd></div>
              <div className="flex items-baseline gap-2"><dt className="order-last text-cream/85">nieuw</dt><dd className="font-display text-2xl font-medium tabular-nums">{daily.newCount}</dd></div>
              {left > 0 && <div className="flex items-baseline gap-2"><dt className="order-last text-cream/85">{daily.estimatedMinutes === 1 ? 'minuut' : 'minuten'}</dt><dd className="font-display text-2xl font-medium tabular-nums"><span className="text-base">ongeveer </span>{daily.estimatedMinutes}</dd></div>}
            </dl>
            {daily.dueLeft > 0 && <p className="mt-2 text-sm text-cream/85">Na deze sessie staan er nog {daily.dueLeft} klaar.</p>}
            <div className="mt-auto flex flex-col gap-3 pt-6 sm:flex-row sm:flex-wrap">
              {left > 0 && <TactileButton href="#/beginner/oefenen" className="btn btn-cream min-h-14 px-7 text-lg"><Play className="size-5 fill-current" aria-hidden /> Start Dagelijkse Sessie</TactileButton>}
              {lastEntry && <TactileButton href={`#/beginner/${lastEntry.slug}/${last.tab}`} className="btn min-h-14 border border-cream/30 hover:bg-cream/10"><span className="truncate">Verder met {lastEntry.title}</span> <ArrowRight className="size-5 shrink-0" aria-hidden /></TactileButton>}
            </div>
            <div className="mt-2">
              <button type="button" aria-expanded={limits} onClick={() => setLimits(!limits)} className="inline-flex min-h-12 items-center gap-1.5 font-medium text-cream/85 hover:text-cream">
                Daglimiet aanpassen <ChevronDown className={`size-4 transition-transform ${limits ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              <Collapse open={limits} className="flex flex-wrap gap-4 pt-1">
                {[['newCards', 'Nieuwe woorden en kaarten', [0, 5, 10, 15, 20, 30]], ['newSentences', 'Nieuwe zinnen en dialoogregels', [0, 3, 5, 8, 10, 15]]].map(([key, label, options]) => (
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

        {struggle.tasks.length > 0 && <StruggleCard count={struggle.total} tasks={struggle.tasks} />}
        <Heatmap />
        <section className="panel p-5 sm:p-6 lg:col-span-3" aria-labelledby="total-title">
          <h2 id="total-title" className="text-xl font-semibold">Jouw voortgang in Beginner</h2>
          <div className="mt-4 grid gap-x-8 gap-y-4 lg:grid-cols-2">
            <Bar label="Geleerde woorden" {...totals.words} />
            <Bar label="Geleerde flipcards" {...totals.flashcards} />
            <Bar label="Geleerde zinnen" {...totals.sentences} tone="bg-accent" />
            <Bar label="Geleerde dialoogregels" {...totals.dialogues} tone="bg-accent" />
          </div>
        </section>
      </div>

      <h2 className="mt-12 mb-5 text-3xl font-semibold">Leerpad</h2>
      <ModuleGrid index={index} modules={modules} items={items} />
    </>
  );
}
