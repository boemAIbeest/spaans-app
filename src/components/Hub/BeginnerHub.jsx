import { useMemo } from 'react';
import { ArrowRight, Lock, Play } from 'lucide-react';
import Heatmap from './Heatmap.jsx';
import { Bar, Loading } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { buildDailySession } from '../../lib/session.js';
import { moduleStats, TYPES, useProgress } from '../../hooks/useProgress.js';

function ModuleCard({ entry, module, items }) {
  const stats = module && !module.error ? moduleStats(module, items) : null;
  const done = stats && stats.total > 0 && stats.learned === stats.total;
  const Tag = entry.isUnlocked ? 'a' : 'div';
  return (
    <Tag href={entry.isUnlocked ? `#/beginner/${entry.slug}/woorden` : undefined}
      className={`panel group flex flex-col p-5 ${entry.isUnlocked ? 'transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg hover:shadow-black/5' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg font-display text-lg font-bold tabular-nums ${done ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand'}`}>{entry.order}</span>
        <h3 className="flex-1 pt-1.5 text-lg leading-snug font-bold">{entry.title}</h3>
        {!entry.isUnlocked && <Lock className="mt-2 size-5" aria-label="Vergrendeld" />}
      </div>
      <p className="mt-3 text-muted">{entry.description}</p>
      <p className="mt-2 text-sm"><span className="font-semibold">Grammatica:</span> {entry.grammarFocus}</p>
      <div className="mt-auto space-y-2.5 pt-5">
        {stats && (<>
          <Bar label="Woorden" {...stats.words} />
          <Bar label="Flipcards" {...stats.flashcards} />
          <Bar label="Zinnen" {...stats.sentences} />
          {stats.dialogues.total > 0 && <Bar label="Dialoogregels" {...stats.dialogues} />}
        </>)}
        {module?.error && <p className="text-la">{module.error}</p>}
      </div>
      {entry.status !== 'ready' && <p className="mt-4 text-sm text-warn">Startversie, wordt nog uitgebreid</p>}
    </Tag>
  );
}

function ModuleGrid({ index, modules, items }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {index.map((entry) => <ModuleCard key={entry.moduleId} entry={entry} module={modules[entry.moduleId]} items={items} />)}
    </div>
  );
}

/** Alleen de modules, voor de knop in de balk onderaan. */
export function ModuleList({ index }) {
  const { items } = useProgress();
  const { data: modules } = useLoad(() => loadAllModules(index), 'all');
  if (!modules) return <Loading />;
  return <><h1 className="mb-5 text-2xl font-bold sm:text-3xl">Modules</h1><ModuleGrid index={index} modules={modules} items={items} /></>;
}

export default function BeginnerHub({ index }) {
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
  const daily = useMemo(() => buildDailySession(loaded, items, opened, settings, Date.now()), [loaded, items, opened, settings]);

  if (!modules) return <Loading />;
  const lastEntry = last && index.find((m) => m.slug === last.slug && m.isUnlocked);
  const started = Object.keys(items).length > 0 || Object.keys(activity).length > 0;

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="flex flex-col rounded-3xl bg-forest p-6 text-white sm:p-8" aria-labelledby="daily-title">
          <h1 id="daily-title" className="font-display text-3xl font-bold sm:text-4xl">{started ? 'Dagelijkse training' : '¡Hola! Begin hier'}</h1>
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/10 p-4"><dt className="text-white/85">Vandaag te herhalen</dt><dd className="mt-1 font-display text-4xl font-bold tabular-nums">{daily.dueCount}</dd></div>
            <div className="rounded-2xl bg-white/10 p-4"><dt className="text-white/85">Nieuwe items vandaag</dt><dd className="mt-1 font-display text-4xl font-bold tabular-nums">{daily.introduced}<span className="text-2xl font-semibold text-white/75"> / {daily.limit}</span></dd></div>
          </dl>
          <p className="mt-4 max-w-prose text-white/85">
            {daily.tasks.length ? 'Flipcards, luisteren, spreken en dialogen door elkaar, uit de modules die je hebt geopend.' : 'Je bent klaar voor vandaag. Open een nieuwe module of verhoog je daglimiet om door te gaan.'}
          </p>
          <details className="mt-3">
            <summary className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">Daglimiet aanpassen</summary>
            <div className="flex flex-wrap gap-4 pt-1 pb-2">
              {[['newCards', 'Nieuwe woorden en kaarten', [0, 5, 10, 15, 20, 30]], ['newSentences', 'Nieuwe zinnen en dialoogregels', [0, 3, 5, 8, 10, 15]]].map(([key, label, options]) => (
                <label key={key} className="text-white/85">{label}
                  <select className="field mt-1 block w-28" value={settings[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>
                    {[...new Set([...options, settings[key]])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </details>
          <div className="mt-auto flex flex-wrap gap-3 pt-5">
            {daily.tasks.length > 0 && <a href="#/beginner/oefenen" className="btn bg-sun px-6 text-lg text-[#15211b] hover:brightness-105"><Play className="size-5 fill-current" aria-hidden /> Start Dagelijkse Training</a>}
            {lastEntry && <a href={`#/beginner/${lastEntry.slug}/${last.tab}`} className="btn border border-white/40 hover:bg-white/10">Verder met {lastEntry.title} <ArrowRight className="size-5 shrink-0" aria-hidden /></a>}
          </div>
        </section>

        <div className="grid content-start gap-5 md:max-lg:grid-cols-2">
        <Heatmap />
        <section className="panel p-5 sm:p-6" aria-labelledby="total-title">
          <h2 id="total-title" className="text-xl font-bold">Jouw voortgang in Beginner</h2>
          <div className="mt-5 space-y-5">
            <Bar label="Geleerde woorden" {...totals.words} />
            <Bar label="Beheerste flipcards" {...totals.flashcards} />
            <Bar label="Begrepen zinnen" {...totals.sentences} />
            <Bar label="Begrepen dialoogregels" {...totals.dialogues} />
          </div>
        </section>
        </div>
      </div>

      <h2 className="mt-12 mb-5 text-2xl font-bold">Modules</h2>
      <ModuleGrid index={index} modules={modules} items={items} />
    </>
  );
}
