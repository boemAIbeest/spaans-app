import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, BookOpen, ChevronDown, Headphones, Layers, ListChecks, MessagesSquare, Mic, NotebookText } from 'lucide-react';
import WordListView from './WordListView.jsx';
import FlashcardDeck from './FlashcardDeck.jsx';
import SentenceTrainer from './SentenceTrainer.jsx';
import DialogueTrainer from './DialogueTrainer.jsx';
import ProductionTrainer from './ProductionTrainer.jsx';
import QuizMix from './QuizMix.jsx';
import AnimatedTabs from '../ui/AnimatedTabs.jsx';
import Collapse from '../ui/Collapse.jsx';
import { stagger, staggerItem } from '../ui/motion.js';
import { ErrorMessage, Loading } from '../ui.jsx';
import { loadModule, useLoad } from '../../lib/data.js';
import { useProgress } from '../../hooks/useProgress.js';

const TABS = [
  { id: 'woorden', label: 'Woordenlijst', short: 'Woorden', icon: BookOpen, View: WordListView },
  { id: 'kaarten', label: 'Flitskaarten', short: 'Kaarten', icon: Layers, View: FlashcardDeck },
  { id: 'zinnen', label: 'Volledige zinnen', short: 'Zinnen', icon: Headphones, View: SentenceTrainer },
  { id: 'dialogen', label: 'Dialogen', short: 'Dialogen', icon: MessagesSquare, View: DialogueTrainer },
  { id: 'spreken', label: 'Actief spreken', short: 'Spreken', icon: Mic, View: ProductionTrainer },
  { id: 'quiz', label: 'Quiz', short: 'Quiz', icon: ListChecks, View: QuizMix },
];

/** Eenvoudige opmaak voor grammarSummary: **kop**, '- ' voor een opsomming en lege regels als scheiding. */
function Grammar({ text }) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="shown" className="grid gap-x-10 gap-y-6 px-5 pt-1 pb-6 sm:px-6 md:grid-cols-2">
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
          <motion.section key={block} variants={staggerItem}>
            {title && <h3 className="mb-1.5 font-display text-xl font-semibold text-accent">{title}</h3>}
            {groups.map((g) => g.bullet
              ? <ul key={g.lines[0]} className="my-1.5 list-disc space-y-0.5 pl-5 marker:text-muted">{g.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              : <p key={g.lines[0]} className="my-1.5">{g.lines.join(' ')}</p>)}
          </motion.section>
        );
      })}
    </motion.div>
  );
}

export default function ModuleWorkspace({ entry, tab, session }) {
  const { data: module, error } = useLoad(() => loadModule(entry.file), entry.file);
  const { visit } = useProgress();
  const [grammar, setGrammar] = useState(false);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];
  useEffect(() => { visit(entry.slug, active.id, entry.moduleId); }, [entry, active.id, visit]);

  if (error) return <ErrorMessage>{error}</ErrorMessage>;
  if (!module) return <Loading />;

  // In de focusmodus blijft dezelfde oefening staan (met je keuzes), alleen de rand eromheen verdwijnt.
  const focus = session && active.id !== 'woorden';
  return (
    <>
      {!focus && (
        <>
          <a href="#/beginner" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-full px-3 font-medium text-muted hover:text-ink"><ArrowLeft className="size-5" aria-hidden /> Alle modules</a>
          <p className="mt-2 font-mono text-sm font-semibold text-muted">Module {entry.order}</p>
          <h1 className="mt-0.5 text-3xl leading-tight font-semibold sm:text-4xl">{module.title}</h1>
          {active.id === 'woorden' && <p className="mt-2 max-w-prose text-muted sm:text-lg">{module.description}</p>}

          <section className="panel mt-5 overflow-hidden">
            <button type="button" aria-expanded={grammar} onClick={() => setGrammar(!grammar)} className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left font-display text-lg font-semibold sm:px-6">
              <NotebookText className="size-5 text-accent" aria-hidden /> Grammatica Spiekbriefje
              <ChevronDown className={`ml-auto size-5 transition-transform duration-300 ${grammar ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            <Collapse open={grammar}><Grammar text={module.grammarSummary} /></Collapse>
          </section>

          <AnimatedTabs tabs stacked label="Leermodus" options={TABS} value={active.id} onChange={(id) => { window.location.hash = `#/beginner/${entry.slug}/${id}`; }} className="mt-4 mb-6" />
        </>
      )}
      <motion.div key={active.id} id="tabpanel" role={focus ? undefined : 'tabpanel'} aria-labelledby={focus ? undefined : `tab-${active.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
        <active.View module={module} session={focus} />
      </motion.div>
    </>
  );
}
