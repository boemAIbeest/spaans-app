import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Eye, Mic, Play, RotateCcw, Volume2 } from 'lucide-react';
import { ModePicker, Notice, RecorderPanel, SpeechPad, TypeInput, useSpeaking, WordFeedback } from './Speaking.jsx';
import FocusShell, { Choice, SessionDone, SetupPanel, Stage, ThumbZone } from '../Layout/FocusShell.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import Collapse from '../ui/Collapse.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING, stagger, staggerItem } from '../ui/motion.js';
import { GradeBar, Key, VoiceNotice, VoicePicker, useKeys } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { productionId, toAudio } from '../../lib/session.js';
import { sentenceTiles } from '../../lib/text.js';
import { compareSpanish } from '../../utils/spanishCompare.js';

const GRADE_KEYS = ['again', 'hard', 'good', 'easy'];
const SELECTIONS = [['all', 'Alle zinnen'], ['todo', 'Nog niet geoefend'], ['difficult', 'Moeilijk']];

function TileBuilder({ tiles, built, setBuilt }) {
  const free = tiles.map((t, i) => [t, i]).filter(([, i]) => !built.includes(i));
  // Elk blokje houdt zijn layoutId: het schuift zichtbaar van de voorraad naar je zin en terug.
  const tile = (i, props) => <motion.button key={i} layoutId={`blokje-${i}`} transition={SPRING} whileTap={{ scale: 0.95 }} type="button" lang="es" {...props}>{tiles[i]}</motion.button>;
  return (
    <div>
      <div className="flex min-h-18 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-line p-2.5" aria-label="Jouw zin" role="group">
        {built.length === 0 && <span className="px-1 text-muted">Tik de blokjes in de goede volgorde.</span>}
        {built.map((i) => tile(i, { 'aria-label': `${tiles[i]}, haal uit je zin`, onClick: () => setBuilt(built.filter((x) => x !== i)), className: 'es min-h-12 rounded-2xl bg-brand-soft px-4 text-lg text-brand' }))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {free.map(([, i]) => tile(i, { onClick: () => setBuilt([...built, i]), className: 'option es min-h-12 px-4 text-lg' }))}
      </div>
      {built.length > 0 && <button type="button" className="mt-2 min-h-12 font-medium text-brand underline-offset-4 hover:underline" onClick={() => setBuilt([])}>Alles wissen</button>}
    </div>
  );
}

export function ProductionExercise({ sentence, onGrade, children }) {
  const { mode, setMode, speech, rec, notice } = useSpeaking();
  const [showNl, setShowNl] = useState(!sentence.productionPrompt);
  const [text, setText] = useState('');
  const [tiles] = useState(() => sentenceTiles(sentence));
  const [built, setBuilt] = useState([]); // indexen in tiles: een blokje kan dezelfde tekst hebben als een ander
  const [checked, setChecked] = useState(null); // { input, result, spoken }
  const compareRef = useRef(null);

  useEffect(() => { if (checked) compareRef.current?.focus(); }, [checked]);

  const voiceOver = () => { rec.stopPlayback(); player.play(toAudio(sentence)); };
  const ownRecording = () => { if (rec.url) rec.play(); };

  const check = () => {
    if (checked) return;
    if (rec.status === 'recording') rec.stop(); // de opname wordt daarna vanzelf beschikbaar
    else if (rec.status === 'requesting') rec.clear();
    const input = { speak: speech.transcript, record: '', type: text, build: built.map((i) => tiles[i]).join(' ') }[mode].trim();
    const accepted = [sentence.es, ...(sentence.acceptedAlternatives ?? [])];
    setChecked({ input, spoken: mode === 'speak', result: input ? compareSpanish(input, accepted) : null });
    player.play(toAudio(sentence));
  };

  const grade = (g) => {
    player.stop();
    rec.stopPlayback();
    onGrade(g);
  };

  useKeys({
    m: () => {
      if (checked) return;
      if (mode === 'speak') { if (speech.busy) speech.stop(); else speech.start(); return; }
      if (mode !== 'record') return;
      if (rec.status === 'recording') rec.stop(); else if (rec.status !== 'requesting') rec.start();
    },
    Enter: check,
    ...(checked ? {
      1: () => grade(GRADE_KEYS[0]), 2: () => grade(GRADE_KEYS[1]), 3: () => grade(GRADE_KEYS[2]), 4: () => grade(GRADE_KEYS[3]),
      r: voiceOver, o: ownRecording,
    } : {}),
  });

  const prompt = sentence.productionPrompt;
  return (
    <>
      <Stage className="space-y-4">
        {children}
        <section className="px-1 text-center" aria-label="Opdracht">
          {prompt ? (
            <>
              <p className="font-display text-2xl leading-snug font-medium text-balance sm:text-3xl">{prompt}</p>
              {!showNl && <TactileButton className="btn mt-2 text-brand hover:bg-sunken" onClick={() => setShowNl(true)}><Eye className="size-5" aria-hidden /> Toon de Nederlandse zin</TactileButton>}
              <Collapse open={showNl} className="pt-4"><p className="rounded-2xl bg-sunken p-3 text-lg"><span className="text-sm text-muted">Nederlands: </span>{sentence.nl}</p></Collapse>
            </>
          ) : (
            <>
              <p className="text-muted">Zeg in het Spaans:</p>
              <p className="mt-1 font-display text-3xl leading-snug font-medium text-balance sm:text-4xl">{sentence.nl}</p>
            </>
          )}
        </section>

        {!checked ? (
          <section className="panel space-y-4 p-4 sm:p-6" aria-label="Stap 1: zeg het hardop">
            <ModePicker mode={mode} setMode={setMode} modes={['speak', 'record', 'type', 'build'].filter((m) => m !== 'speak' || speech.supported)} />
            <Notice>{notice}</Notice>
            {mode === 'speak' && <SpeechPad speech={speech} />}
            {mode === 'record' && <RecorderPanel rec={rec} />}
            {mode === 'type' && <TypeInput text={text} setText={setText} onEnter={check} />}
            {mode === 'build' && <TileBuilder tiles={tiles} built={built} setBuilt={setBuilt} />}
          </section>
        ) : (
          <motion.section ref={compareRef} tabIndex={-1} variants={stagger} initial="hidden" animate="shown" className="panel space-y-5 p-5 outline-none sm:p-8" aria-label="Stap 2: vergelijk">
            <motion.div variants={staggerItem} className="rounded-2xl bg-brand-soft p-5 text-center">
              <div className="flex items-center justify-center gap-3 text-sm font-semibold text-brand">Zo kan het <ItemWaveform id={sentence.id} bars={7} className="h-6 text-brand" /></div>
              <p lang="es" className="es mt-2 text-2xl text-balance sm:text-3xl">{sentence.es}</p>
            </motion.div>
            <motion.div variants={staggerItem} className="flex flex-wrap justify-center gap-2">
              <TactileButton className="btn-plain" onClick={voiceOver}><Volume2 className="size-5" aria-hidden /> Speel voice-over <Key>R</Key></TactileButton>
              {rec.url && <TactileButton className="btn-plain" onClick={() => (rec.playing ? rec.stopPlayback() : ownRecording())}><Play className="size-5 fill-current" aria-hidden /> Speel mijn opname <Key>O</Key></TactileButton>}
              {rec.url && <TactileButton className="btn-plain" onClick={() => rec.play(() => player.play(toAudio(sentence)))}>Speel na elkaar</TactileButton>}
            </motion.div>
            {rec.status === 'recording' && <p className="text-sm text-muted" role="status">Je opname wordt nog afgerond.</p>}

            <motion.div variants={staggerItem}>
              {checked.result
                ? <WordFeedback {...checked} />
                : <p className="text-center text-muted">Luister naar de voice-over en vergelijk die zelf met wat je zei.</p>}
            </motion.div>

            {!!sentence.acceptedAlternatives?.length && (
              <motion.div variants={staggerItem}>
                <p className="font-semibold">Ook goed:</p>
                <ul className="mt-1 space-y-1">{sentence.acceptedAlternatives.map((a) => <li key={a} lang="es" className="es text-lg">{a}</li>)}</ul>
              </motion.div>
            )}
            <motion.div variants={staggerItem} className="space-y-2 rounded-2xl bg-accent-soft p-4 text-sm">
              {sentence.literalNl && <p><span className="font-semibold text-accent">Letterlijk: </span>{sentence.literalNl}</p>}
              {sentence.grammarTip && <p><span className="font-semibold text-accent">Tip: </span>{sentence.grammarTip}</p>}
            </motion.div>
            <div className="space-y-2">
              <VoiceNotice ids={[sentence.id]} />
              <VoicePicker item={sentence} />
            </div>
          </motion.section>
        )}
      </Stage>

      <ThumbZone>
        {checked ? (
          <div className="enter">
            <p className="mb-2 text-center text-sm font-semibold">Hoe vloeiend kwam het eruit?</p>
            <GradeBar id={productionId(sentence.id)} onGrade={grade} />
          </div>
        ) : <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={check}>Controleer &amp; Vergelijk <Key>Enter</Key></TactileButton>}
      </ThumbZone>
    </>
  );
}

export default function ProductionTrainer({ module, session }) {
  const [selection, setSelection] = useState('all');
  const [run, setRun] = useState(0);
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(false);

  // Selectie vastleggen op het moment van kiezen, zodat de lijst niet verspringt terwijl je oefent.
  const sentences = useMemo(() => {
    const { items } = progress.get();
    return module.sentences.filter((s) => {
      const status = statusOf(items, productionId(s.id));
      return selection === 'all' || (selection === 'todo' ? status === 'new' : status === 'difficult');
    });
  }, [module, selection, run, session]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { player.stop(); setPos(0); setDone(false); };
  useEffect(() => { setPos(0); setDone(false); }, [session]);
  const go = (step) => { player.stop(); setPos((p) => Math.min(Math.max(p + step, 0), sentences.length - 1)); };
  const onGrade = (g) => {
    progress.grade(productionId(sentences[pos].id), g);
    if (pos >= sentences.length - 1) { player.stop(); setDone(true); } else setPos(pos + 1);
  };

  const sentence = sentences[pos];
  if (session && sentence)
    return (
      <FocusShell label={`Spreken: ${module.title}`} pos={pos + 1} done={done ? sentences.length : pos} total={sentences.length} step={done ? 'klaar' : pos} voice={false}>
        {done ? (
          <SessionDone actions={<>
            <TactileButton className="btn-primary" onClick={() => { setRun((x) => x + 1); reset(); if (selection !== 'all') setSelection('all'); }}><RotateCcw className="size-5" aria-hidden /> Opnieuw beginnen</TactileButton>
            <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
          </>}><p>Je hebt {sentences.length} {sentences.length === 1 ? 'opdracht' : 'opdrachten'} gedaan. Je beoordelingen bepalen wanneer ze terugkomen.</p></SessionDone>
        ) : (
          <motion.div key={`${run}-${sentence.id}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="flex flex-1 flex-col">
            <ProductionExercise sentence={sentence} onGrade={onGrade}>
              <div className="flex items-center justify-between">
                <TactileButton className="btn btn-icon rounded-full hover:bg-sunken" aria-label="Vorige opdracht" disabled={pos === 0} onClick={() => go(-1)}><ChevronLeft className="size-6" aria-hidden /></TactileButton>
                <TactileButton className="btn btn-icon rounded-full hover:bg-sunken" aria-label="Volgende opdracht" disabled={pos === sentences.length - 1} onClick={() => go(1)}><ChevronRight className="size-6" aria-hidden /></TactileButton>
              </div>
            </ProductionExercise>
          </motion.div>
        )}
      </FocusShell>
    );

  return (
    <SetupPanel icon={Mic} title="Actief spreken" text="Je krijgt een situatie of een Nederlandse zin en zegt die in het Spaans. Daarna hoor je hoe een Spaanse stem het zegt en vergelijk je zelf."
      action={sentences.length
        ? <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {sentences.length} {sentences.length === 1 ? 'opdracht' : 'opdrachten'}</TactileButton>
        : <div className="rounded-2xl bg-sunken p-4 text-center">
            <p>{selection === 'difficult' ? 'Je hebt nog geen spreekopdrachten als moeilijk beoordeeld.' : selection === 'todo' ? 'Je hebt alle spreekopdrachten van deze module al geoefend.' : 'Deze module heeft nog geen zinnen om te oefenen.'}</p>
            {selection !== 'all' && <TactileButton className="btn-plain mt-3" onClick={() => { reset(); setSelection('all'); }}>Alle zinnen tonen</TactileButton>}
          </div>}>
      <Choice label="Welke opdrachten" value={selection} onChange={(v) => { reset(); setSelection(v); }} options={SELECTIONS} />
    </SetupPanel>
  );
}
