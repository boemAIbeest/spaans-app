import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Volume2 } from 'lucide-react';
import { FlipCard, QueueDone, useSessionQueue } from '../Module/CardSession.jsx';
import { Avatar, TONES } from '../Module/DialogueTrainer.jsx';
import { SentenceCard } from '../Module/SentenceTrainer.jsx';
import { ProductionExercise } from '../Module/ProductionTrainer.jsx';
import FocusShell, { SessionDone, Stage, ThumbZone } from '../Layout/FocusShell.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import Collapse from '../ui/Collapse.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { GradeBar, Key, Loading, useKeys, VoiceNotice } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { buildDailySession, lineAudio, toAudio } from '../../lib/session.js';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, useProgress } from '../../hooks/useProgress.js';

const KINDS = { card: 'Flipcard', listen: 'Luisteren', produce: 'Spreken', dialogue: 'Dialoog' };

const gradeKeys = (active, grade) => ({
  1: () => active && grade('again'), 2: () => active && grade('hard'), 3: () => active && grade('good'), 4: () => active && grade('easy'),
});

/** Luisterzin: eerst horen, dan de tekst en de vertaling, dan pas beoordelen. */
function ListenTask({ task, words, onGrade, children }) {
  const [understood, setUnderstood] = useState(false);
  const { sentence } = task;
  const grade = (g) => { player.stop(); onGrade(g); };
  useEffect(() => { player.play(toAudio(sentence), { loopable: true }); }, [sentence]);
  useKeys({ ...gradeKeys(understood, grade), r: () => player.play(toAudio(sentence), { loopable: true }), Space: () => player.toggle(toAudio(sentence), { loopable: true }) });
  return <SentenceCard sentence={sentence} words={words} blind onUnderstood={() => setUnderstood(true)} onGrade={grade}>{children}</SentenceCard>;
}

/** Eén regel uit een dialoog, met de vorige regel als context. */
function DialogueTask({ task, onGrade, children }) {
  const [shown, setShown] = useState(false);
  const { line, previous, dialogue } = task;
  const grade = (g) => { player.stop(); onGrade(g); };
  const name = (l) => dialogue.speakers[l.speaker].name;
  useEffect(() => { player.play(lineAudio(line)); }, [line]);
  useKeys({ ...gradeKeys(shown, grade), r: () => player.play(lineAudio(line)), Space: () => setShown(true) });
  return (
    <>
      <Stage>
        {children}
        <div className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold">{dialogue.title}</h2>
          <p className="mt-1 text-muted">{dialogue.situationNl}</p>
          {previous && (
            <div className="mt-6 flex max-w-[92%] items-end gap-2">
              <Avatar name={name(previous)} tone={TONES[0]} />
              <div className="rounded-3xl rounded-bl-md border border-line bg-bg px-4 py-3">
                <p className="text-sm font-semibold text-brand">{name(previous)}</p>
                <p lang="es" className="es text-lg">{previous.es}</p>
              </div>
            </div>
          )}
          <div className="mt-4 flex items-end justify-end gap-2">
            <div className="min-w-0 rounded-3xl rounded-br-md bg-accent-soft px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-accent">{name(line)}</p>
                <ItemWaveform id={line.lineId} bars={6} className="h-6 text-brand" />
                <TactileButton className="btn-plain btn-icon rounded-full" aria-label="Luister opnieuw" onClick={() => player.play(lineAudio(line))}><Volume2 className="size-5" aria-hidden /></TactileButton>
              </div>
              {!shown && <p className="mt-1">Wat zegt {name(line)}?</p>}
              <Collapse open={shown}>
                <p lang="es" className="es mt-1 text-2xl">{line.es}</p>
                <p className="mt-3 font-semibold">{line.nl}</p>
                <p className="mt-1 text-sm">Letterlijk: {line.literalNl}</p>
                <p className="mt-2 text-sm">{line.grammarNote}</p>
              </Collapse>
            </div>
            <Avatar name={name(line)} tone={TONES[1]} />
          </div>
          <div className="mt-4"><VoiceNotice ids={[line.lineId]} /></div>
        </div>
      </Stage>
      <ThumbZone>
        {shown ? <div className="enter"><GradeBar id={task.id} onGrade={grade} /></div>
          : <TactileButton className="btn-primary min-h-16 w-full text-lg" onClick={() => setShown(true)}><Eye className="size-5" aria-hidden /> Toon tekst en vertaling <Key>Spatie</Key></TactileButton>}
      </ThumbZone>
    </>
  );
}

function Session({ tasks, modules, index, onAgain }) {
  const { settings } = useProgress();
  const [ids] = useState(() => tasks.map((t) => t.id));
  const [fresh] = useState(() => new Set(ids.filter((id) => !progress.get().items[id])));
  const session = useSessionQueue(ids);
  const task = tasks.find((t) => t.id === session.current);
  const module = task && modules.find((m) => m.moduleId === task.moduleId);
  const common = { onGrade: session.grade };
  const tags = task && (
    <p className="mb-3 flex flex-wrap items-center justify-center gap-2 text-center">
      <span className="chip bg-brand-soft text-brand">{KINDS[task.kind]}</span>
      {fresh.has(task.id) && <span className="chip bg-accent-soft text-accent">Nieuw</span>}
      <span className="text-sm text-muted">{index.find((m) => m.moduleId === task.moduleId).order}. {module.title}</span>
    </p>
  );

  return (
    <FocusShell label="Dagelijkse sessie" pos={session.done + 1} done={session.done} total={ids.length} step={session.turn} closeHref="#/beginner" autoplay>
      {task ? (
        // Kaarten die op elkaar volgen houden dezelfde stapel, zodat de oude kaart echt wegschuift.
        <motion.div key={task.kind === 'card' ? 'kaarten' : session.turn} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="flex flex-1 flex-col">
          {task.kind === 'card' && <FlipCard card={task.card} turn={session.turn} left={session.left} direction={settings.direction} autoplay={settings.autoplay} announce {...common}>{tags}</FlipCard>}
          {task.kind === 'listen' && <ListenTask task={task} words={new Map(module.words.map((w) => [w.id, w]))} {...common}>{tags}</ListenTask>}
          {task.kind === 'produce' && <ProductionExercise sentence={task.sentence} {...common}>{tags}</ProductionExercise>}
          {task.kind === 'dialogue' && <DialogueTask task={task} {...common}>{tags}</DialogueTask>}
        </motion.div>
      ) : (
        <QueueDone count={ids.length} missed={session.missed} noun={['oefening', 'oefeningen']} actions={<>
          <TactileButton className="btn-primary" href="#/beginner">Naar het overzicht</TactileButton>
          <TactileButton className="btn-plain" onClick={onAgain}>Kijk of er nog meer is</TactileButton>
        </>} />
      )}
    </FocusShell>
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
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4">
        <SessionDone title="¡Hasta mañana!" actions={<TactileButton className="btn-primary" href="#/beginner">Naar het overzicht</TactileButton>}>
          <p>Je bent klaar voor vandaag. Morgen staat er weer een sessie voor je klaar.</p>
          <p className="mt-2 text-base">Wil je toch verder? Open een module, of verhoog je daglimiet op het overzicht.</p>
        </SessionDone>
      </div>
    );
  return <Session key={run.round} tasks={run.daily.tasks} modules={modules} index={index} onAgain={again} />;
}

export default function DailySession({ index }) {
  const { data } = useLoad(() => loadAllModules(index), 'all');
  return data ? <Loaded index={index} modules={index.filter((m) => m.isUnlocked).map((m) => data[m.moduleId]).filter((m) => !m.error)} /> : <Loading />;
}
