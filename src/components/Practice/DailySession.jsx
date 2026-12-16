import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, Volume2 } from 'lucide-react';
import { FlipCard, SessionBar, SessionDone, useSessionQueue } from '../Module/CardSession.jsx';
import { SentenceCard } from '../Module/SentenceTrainer.jsx';
import { ProductionExercise } from '../Module/ProductionTrainer.jsx';
import { GradeBar, Key, Loading, RatePicker, useKeys, VoiceNotice } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { buildDailySession, lineAudio, toAudio } from '../../lib/session.js';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, useProgress } from '../../hooks/useProgress.js';

const KINDS = { card: 'Flipcard', listen: 'Luisteren', produce: 'Spreken', dialogue: 'Dialoog' };

const gradeKeys = (active, grade) => ({
  1: () => active && grade('again'), 2: () => active && grade('hard'), 3: () => active && grade('good'), 4: () => active && grade('easy'),
});

/** Luisterzin: eerst horen, dan de tekst en de vertaling, dan pas beoordelen. */
function ListenTask({ task, words, onGrade }) {
  const [understood, setUnderstood] = useState(false);
  const { sentence } = task;
  const grade = (g) => { player.stop(); onGrade(g); };
  useEffect(() => { player.play(toAudio(sentence), { loopable: true }); }, [sentence]);
  useKeys({ ...gradeKeys(understood, grade), r: () => player.play(toAudio(sentence), { loopable: true }), Space: () => player.toggle(toAudio(sentence), { loopable: true }) });
  return (
    <>
      <SentenceCard sentence={sentence} words={words} blind onUnderstood={() => setUnderstood(true)} />
      {understood && <div className="enter mt-4"><GradeBar id={task.id} onGrade={grade} /></div>}
    </>
  );
}

/** Eén regel uit een dialoog, met de vorige regel als context. */
function DialogueTask({ task, onGrade }) {
  const [shown, setShown] = useState(false);
  const { line, previous, dialogue } = task;
  const grade = (g) => { player.stop(); onGrade(g); };
  const name = (l) => dialogue.speakers[l.speaker].name;
  useEffect(() => { player.play(lineAudio(line)); }, [line]);
  useKeys({ ...gradeKeys(shown, grade), r: () => player.play(lineAudio(line)), Space: () => setShown(true) });
  return (
    <>
      <div className="panel p-5 sm:p-8">
        <h2 className="text-xl font-bold">{dialogue.title}</h2>
        <p className="mt-1 text-muted">{dialogue.situationNl}</p>
        {previous && (
          <div className="mt-5 max-w-[85%] rounded-2xl bg-sunken px-4 py-3">
            <p className="text-sm font-semibold text-muted">{name(previous)}</p>
            <p lang="es" className="text-lg">{previous.es}</p>
          </div>
        )}
        <div className="mt-3 ml-auto max-w-[85%] rounded-2xl bg-brand-soft px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold">{name(line)}</p>
            <button type="button" className="btn-plain btn-icon" aria-label="Luister opnieuw" onClick={() => player.play(lineAudio(line))}><Volume2 className="size-5" aria-hidden /></button>
          </div>
          {shown ? (
            <div className="enter">
              <p lang="es" className="mt-1 text-xl font-bold">{line.es}</p>
              <p className="mt-2">{line.nl}</p>
              <p className="mt-1 text-sm text-muted">Letterlijk: {line.literalNl}</p>
              <p className="mt-2 text-sm">{line.grammarNote}</p>
            </div>
          ) : <p className="mt-1">Wat zegt {name(line)}?</p>}
        </div>
        <div className="mt-3"><VoiceNotice ids={[line.lineId]} /></div>
        <div className="mt-2 flex justify-center"><RatePicker /></div>
      </div>
      <div className="mt-4">
        {shown ? <div className="enter"><GradeBar id={task.id} onGrade={grade} /></div>
          : <button type="button" className="btn-primary min-h-16 w-full text-lg" onClick={() => setShown(true)}><Eye className="size-5" aria-hidden /> Toon tekst en vertaling <Key>Spatie</Key></button>}
      </div>
    </>
  );
}

function Session({ tasks, modules, index, onAgain }) {
  const { settings } = useProgress();
  const [ids] = useState(() => tasks.map((t) => t.id));
  const [fresh] = useState(() => new Set(ids.filter((id) => !progress.get().items[id])));
  const session = useSessionQueue(ids);
  const task = tasks.find((t) => t.id === session.current);

  useEffect(() => { window.scrollTo(0, 0); }, [session.turn]);

  if (!task)
    return (
      <SessionDone count={ids.length} missed={session.missed} noun={['oefening', 'oefeningen']}>
        <a className="btn-primary" href="#/beginner">Naar het overzicht</a>
        <button type="button" className="btn-plain" onClick={onAgain}>Kijk of er nog meer is</button>
      </SessionDone>
    );

  const module = modules.find((m) => m.moduleId === task.moduleId);
  const common = { onGrade: session.grade };
  return (
    <div className="mx-auto max-w-3xl">
      <SessionBar done={session.done} total={ids.length} />
      <p className="mb-3 flex flex-wrap items-center gap-2">
        <span className="chip bg-sunken">{KINDS[task.kind]}</span>
        {fresh.has(task.id) && <span className="chip bg-warn-soft text-warn">Nieuw</span>}
        <span className="text-sm text-muted">{index.find((m) => m.moduleId === task.moduleId).order}. {module.title}</span>
      </p>
      <div key={session.turn} className="enter">
        {task.kind === 'card' && <FlipCard card={task.card} direction={settings.direction} autoplay={settings.autoplay} announce {...common} />}
        {task.kind === 'listen' && <ListenTask task={task} words={new Map(module.words.map((w) => [w.id, w]))} {...common} />}
        {task.kind === 'produce' && <ProductionExercise sentence={task.sentence} {...common} />}
        {task.kind === 'dialogue' && <DialogueTask task={task} {...common} />}
      </div>
    </div>
  );
}

const build = (modules) => {
  const { items, opened, settings } = progress.get();
  return buildDailySession(modules, items, opened, settings, Date.now());
};

function Loaded({ modules, index }) {
  // De sessie ligt vast vanaf de start, zodat oefeningen niet verschuiven terwijl je bezig bent.
  const [run, setRun] = useState(() => ({ round: 0, daily: build(modules) }));
  const again = () => setRun({ round: run.round + 1, daily: build(modules) });
  if (!run.daily.tasks.length)
    return (
      <div className="panel mx-auto max-w-2xl p-10 text-center">
        <p className="text-lg">Je bent klaar voor vandaag. Morgen staat er weer een training voor je klaar.</p>
        <p className="mt-2 text-muted">Wil je toch verder? Open een module, of verhoog je daglimiet op het overzicht.</p>
        <a className="btn-primary mt-5" href="#/beginner">Naar het overzicht</a>
      </div>
    );
  return <Session key={run.round} tasks={run.daily.tasks} modules={modules} index={index} onAgain={again} />;
}

export default function DailySession({ index }) {
  const { data } = useLoad(() => loadAllModules(index), 'all');
  return (
    <>
      <a href="#/beginner" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 font-medium text-muted hover:text-ink"><ArrowLeft className="size-5" aria-hidden /> Stoppen</a>
      <h1 className="mb-4 text-center text-2xl font-bold sm:text-3xl">Dagelijkse training</h1>
      {data ? <Loaded index={index} modules={index.filter((m) => m.isUnlocked).map((m) => data[m.moduleId]).filter((m) => !m.error)} /> : <Loading />}
    </>
  );
}
