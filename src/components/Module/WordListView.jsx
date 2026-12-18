import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import TactileButton from '../ui/TactileButton.jsx';
import { PlayButton, RatePicker, Spanish, STATUS_OPTIONS, Toggle, VoiceNotice, VoicePicker } from '../ui.jsx';
import { statusOf, useProgress } from '../../hooks/useProgress.js';
import { stripAccents } from '../../lib/text.js';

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
    <button type="button" aria-label={open ? undefined : label} onClick={() => setOpen(!open)} className="block min-h-12 w-full rounded-xl text-left hover:bg-sunken">
      <div aria-hidden={!open} className={`transition duration-200 ${open ? '' : 'opacity-60 blur-md select-none'}`}>{children}</div>
    </button>
  );
}

const genderLabel = { m: ' (m)', v: ' (v)', onzijdig: ' (o)' };

// Elke status: een stip plus tekst, zodat kleur nooit het enige signaal is.
const DOT = { new: 'bg-control', learning: 'bg-accent', mastered: 'bg-good', struggle: 'bg-warn' };
const TEXT = { new: 'text-muted', learning: 'text-accent', mastered: 'text-good', struggle: 'text-warn' };
const LABEL = Object.fromEntries(STATUS_OPTIONS);

function StatusDot({ id, items }) {
  const st = statusOf(items, id);
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap ${TEXT[st]}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${DOT[st]}`} aria-hidden />{LABEL[st]}
    </span>
  );
}

const WordRow = memo(function WordRow({ word, items, hideNl, hideEs }) {
  return (
    <li className="lazy-row grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-3 border-b border-line p-4 last:border-0 sm:p-5 md:grid-cols-[auto_1fr_1fr_9rem]">
      <PlayButton item={word} label={hideEs ? 'Luister naar het woord' : undefined} />
      <Veil hidden={hideEs} label="Spaans verborgen, klik om te tonen">
        <Spanish es={word.es} gender={word.gender} className="es text-2xl" />
        <p lang="es" className="mt-1 font-display text-lg font-normal">{word.exampleEs}</p>
      </Veil>
      <div className="max-md:col-start-2">
        <Veil hidden={hideNl} label="Nederlands verborgen, klik om te tonen">
          <p className="text-lg font-semibold">{word.nl}</p>
          <p className="mt-0.5 text-muted">{word.exampleNl}</p>
        </Veil>
      </div>
      <div className="flex flex-col items-start gap-2 max-md:col-start-2 md:row-span-2 md:items-end">
        <StatusDot id={word.id} items={items} />
        <span className="text-sm text-muted">{word.pos}{genderLabel[word.gender] ?? ''}</span>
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
    (!pos || w.pos === pos) && (status === 'all' || statusOf(items, w.id) === status) && (!term || searchable(`${w.es} ${w.nl} ${w.exampleEs} ${w.exampleNl}`).includes(term)));
  const reset = () => { setQuery(''); setPos(''); setStatus('all'); };

  return (
    <>
      <div className="panel grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto] sm:p-5">
        <label className="relative block">
          <span className="sr-only">Zoek in Spaans en Nederlands</span>
          <Search className="pointer-events-none absolute top-3.5 left-4 size-5 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek in Spaans of Nederlands" className="field w-full pl-12" />
        </label>
        <label><span className="sr-only">Woordsoort</span>
          <select value={pos} onChange={(e) => setPos(e.target.value)} className="field w-full">
            <option value="">Alle woordsoorten</option>
            {posOptions.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </label>
        <label><span className="sr-only">Leerstatus</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="field w-full">
            {STATUS_OPTIONS.map(([id, text]) => <option key={id} value={id}>{id === 'all' ? 'Elke leerstatus' : text}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
        <Toggle checked={hideNl} onChange={setHideNl}>Verberg Nederlands</Toggle>
        <Toggle checked={hideEs} onChange={setHideEs}>Verberg Spaans</Toggle>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto"><VoicePicker className="w-full sm:w-64" /><RatePicker /></div>
      </div>

      <p className="mt-5 mb-2 text-sm text-muted" role="status">
        {shown.length} van {module.words.length} woorden. <span lang="es" className="chip bg-accent-soft text-accent">el</span> is mannelijk, <span lang="es" className="chip bg-brand-soft text-brand">la</span> is vrouwelijk.
      </p>
      {shown.length ? (
        <ul className="panel">{shown.map((w) => <WordRow key={w.id} word={w} items={items} hideNl={hideNl} hideEs={hideEs} />)}</ul>
      ) : (
        <div className="panel p-10 text-center">
          <p className="text-lg">Geen woorden gevonden met deze filters.</p>
          <TactileButton className="btn-plain mt-4" onClick={reset}>Filters wissen</TactileButton>
        </div>
      )}
      <VoiceNotice floating />
    </>
  );
}
