import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PlayButton, RatePicker, Spanish, StatusButtons, Toggle, VoiceNotice, VoicePicker } from '../ui.jsx';
import { statusOf, useProgress } from '../../hooks/useProgress.js';
import { stripAccents } from '../../lib/text.js';

const STATUS = [['all', 'Alles'], ['todo', 'Nog leren'], ['difficult', 'Moeilijk'], ['learned', 'Geleerd']];
const matches = (filter, status) => filter === 'all' || (filter === 'todo' ? status !== 'learned' : status === filter);
const searchable = (s) => stripAccents(s.toLowerCase()).replace(/ñ/g, 'n');
const REVEAL_MS = 5000;

/** Verbergt de inhoud achter een waas. Klikken onthult hem vijf seconden. */
function Veil({ hidden, label, children }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [hidden]);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => setOpen(false), REVEAL_MS);
    return () => clearTimeout(t);
  }, [open]);
  if (!hidden) return <div>{children}</div>;
  return (
    <button type="button" aria-label={open ? undefined : label} onClick={() => setOpen(!open)} className="block w-full rounded-lg text-left hover:bg-sunken">
      <div aria-hidden={!open} className={`transition duration-200 ${open ? '' : 'opacity-60 blur-md select-none'}`}>{children}</div>
    </button>
  );
}

const badge = (w) => (w.gender === 'm' ? 'bg-el-soft text-el' : w.gender === 'v' ? 'bg-la-soft text-la' : 'bg-sunken text-muted');
const genderLabel = { m: ' (m)', v: ' (v)', onzijdig: ' (o)' };

const WordRow = memo(function WordRow({ word, items, hideNl, hideEs }) {
  return (
    <li className="lazy-row grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-3 border-b border-line p-4 last:border-0 md:grid-cols-[auto_1fr_1fr_auto]">
      <PlayButton item={word} label={hideEs ? 'Luister naar het woord' : undefined} />
      <Veil hidden={hideEs} label="Spaans verborgen, klik om te tonen">
        <Spanish es={word.es} gender={word.gender} className="text-xl font-bold" />
        <p lang="es" className="mt-0.5">{word.exampleEs}</p>
      </Veil>
      <div className="max-md:col-start-2">
        <Veil hidden={hideNl} label="Nederlands verborgen, klik om te tonen">
          <p className="text-lg font-semibold">{word.nl}</p>
          <p className="mt-0.5 text-muted">{word.exampleNl}</p>
        </Veil>
      </div>
      <div className="flex flex-col items-start gap-2 max-md:col-start-2 md:row-span-2 md:items-end">
        <StatusButtons id={word.id} items={items} />
        <span className={`chip ${badge(word)}`}>{word.pos}{genderLabel[word.gender] ?? ''}</span>
      </div>
      {!hideNl && !hideEs && <p className="col-start-2 text-sm text-muted md:col-end-4">{word.note}</p>}
    </li>
  );
}, (a, b) => a.word === b.word && a.hideNl === b.hideNl && a.hideEs === b.hideEs && a.items[a.word.id] === b.items[b.word.id]);

export default function WordListView({ module }) {
  const { items } = useProgress();
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('');
  const [status, setStatus] = useState('all');
  const [hideNl, setHideNl] = useState(false);
  const [hideEs, setHideEs] = useState(false);
  const term = useDeferredValue(searchable(query.trim()));

  const posOptions = useMemo(() => [...new Set(module.words.map((w) => w.pos))].sort(), [module]);
  const shown = module.words.filter((w) =>
    (!pos || w.pos === pos) && matches(status, statusOf(items, w.id)) && (!term || searchable(`${w.es} ${w.nl} ${w.exampleEs} ${w.exampleNl}`).includes(term)));
  const reset = () => { setQuery(''); setPos(''); setStatus('all'); };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="relative block">
          <span className="sr-only">Zoek in Spaans en Nederlands</span>
          <Search className="pointer-events-none absolute top-3 left-3 size-5 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek in Spaans of Nederlands" className="field w-full pl-10" />
        </label>
        <label><span className="sr-only">Woordsoort</span>
          <select value={pos} onChange={(e) => setPos(e.target.value)} className="field w-full">
            <option value="">Alle woordsoorten</option>
            {posOptions.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div role="group" aria-label="Leerstatus" className="flex flex-wrap gap-1 rounded-xl bg-sunken p-1">
          {STATUS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}
              className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${status === id ? 'bg-surface shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        <Toggle checked={hideNl} onChange={setHideNl}>Verberg Nederlands</Toggle>
        <Toggle checked={hideEs} onChange={setHideEs}>Verberg Spaans</Toggle>
        <div className="flex flex-wrap items-center gap-3 lg:ml-auto"><VoicePicker className="w-64 max-w-full" /><RatePicker /></div>
      </div>

      <p className="mt-5 mb-2 text-sm text-muted" role="status">
        {shown.length} van {module.words.length} woorden. <span className="font-semibold text-el">el</span> is mannelijk, <span className="font-semibold text-la">la</span> is vrouwelijk.
      </p>
      {shown.length ? (
        <ul className="panel">{shown.map((w) => <WordRow key={w.id} word={w} items={items} hideNl={hideNl} hideEs={hideEs} />)}</ul>
      ) : (
        <div className="panel p-10 text-center">
          <p className="text-lg">Geen woorden gevonden met deze filters.</p>
          <button type="button" className="btn-plain mt-4" onClick={reset}>Filters wissen</button>
        </div>
      )}
      <VoiceNotice floating />
    </>
  );
}
