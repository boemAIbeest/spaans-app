import { useEffect } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, Headphones, Layers, ListChecks, MessagesSquare, Mic, NotebookText } from 'lucide-react';
import WordListView from './WordListView.jsx';
import FlashcardDeck from './FlashcardDeck.jsx';
import SentenceTrainer from './SentenceTrainer.jsx';
import DialogueTrainer from './DialogueTrainer.jsx';
import ProductionTrainer from './ProductionTrainer.jsx';
import QuizMix from './QuizMix.jsx';
import { ErrorMessage, Loading } from '../ui.jsx';
import { loadModule, useLoad } from '../../lib/data.js';
import { useProgress } from '../../hooks/useProgress.js';

const TABS = [
  { id: 'woorden', label: 'Woordenlijst', short: 'Woorden', icon: BookOpen, View: WordListView },
  { id: 'kaarten', label: 'Flipcards', short: 'Kaarten', icon: Layers, View: FlashcardDeck },
  { id: 'zinnen', label: 'Volledige zinnen', short: 'Zinnen', icon: Headphones, View: SentenceTrainer },
  { id: 'dialogen', label: 'Dialogen & Context', short: 'Dialoog', icon: MessagesSquare, View: DialogueTrainer },
  { id: 'spreken', label: 'Actief Produceren & Spreken', short: 'Spreken', icon: Mic, View: ProductionTrainer },
  { id: 'quiz', label: 'Quiz / Mix', short: 'Quiz', icon: ListChecks, View: QuizMix },
];

/** Eenvoudige opmaak voor grammarSummary: **kop**, '- ' voor een opsomming en lege regels als scheiding. */
function Grammar({ text }) {
  return (
    <div className="grid gap-x-10 gap-y-6 px-5 pb-6 md:grid-cols-2">
      {text.split(/\n\s*\n/).map((block) => {
        const lines = block.split('\n');
        const title = lines[0].match(/^\*\*(.+)\*\*$/)?.[1];
        const groups = [];
        for (const line of title ? lines.slice(1) : lines) {
          const bullet = line.startsWith('- ');
          const prev = groups.at(-1);
          if (prev && prev.bullet === bullet) prev.lines.push(bullet ? line.slice(2) : line);
          else groups.push({ bullet, lines: [bullet ? line.slice(2) : line] });
        }
        return (
          <section key={block}>
            {title && <h3 className="mb-1.5 text-lg font-bold">{title}</h3>}
            {groups.map((g) => g.bullet
              ? <ul key={g.lines[0]} className="my-1.5 list-disc space-y-0.5 pl-5 marker:text-muted">{g.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              : <p key={g.lines[0]} className="my-1.5">{g.lines.join(' ')}</p>)}
          </section>
        );
      })}
    </div>
  );
}

export default function ModuleWorkspace({ entry, tab }) {
  const { data: module, error } = useLoad(() => loadModule(entry.file), entry.file);
  const { visit } = useProgress();
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  useEffect(() => { visit(entry.slug, active.id, entry.moduleId); }, [entry, active.id, visit]);

  if (error) return <ErrorMessage>{error}</ErrorMessage>;
  if (!module) return <Loading />;

  const onTabKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(active) + step + TABS.length) % TABS.length];
    window.location.hash = `#/beginner/${entry.slug}/${next.id}`;
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <>
      <a href="#/beginner" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 font-medium text-muted hover:text-ink"><ArrowLeft className="size-5" aria-hidden /> Alle modules</a>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{entry.order}. {module.title}</h1>
      {active.id === 'woorden' && <p className="mt-2 max-w-prose text-lg text-muted">{module.description}</p>}

      <details className="panel group mt-4">
        <summary className="flex min-h-12 list-none items-center gap-3 rounded-2xl px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          <NotebookText className="size-5 text-brand" aria-hidden /> Grammatica Spiekbriefje
          <ChevronDown className="ml-auto size-5 transition group-open:rotate-180" aria-hidden />
        </summary>
        <Grammar text={module.grammarSummary} />
      </details>

      <div role="tablist" aria-label="Leermodus" onKeyDown={onTabKey} className="mt-4 mb-5 grid grid-cols-6 border-b border-line">
        {TABS.map(({ id, label, short, icon: Icon }) => {
          const selected = id === active.id;
          return (
            <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={selected} aria-controls="tabpanel" tabIndex={selected ? 0 : -1}
              onClick={() => { window.location.hash = `#/beginner/${entry.slug}/${id}`; }}
              className={`-mb-px flex min-h-14 flex-col items-center justify-center gap-1 border-b-3 px-0.5 py-2 text-center leading-tight font-semibold transition ${selected ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className="text-xs md:hidden">{short}</span><span className="text-sm max-md:hidden">{label}</span>
            </button>
          );
        })}
      </div>
      <div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${active.id}`}>
        <active.View key={active.id} module={module} />
      </div>
    </>
  );
}
