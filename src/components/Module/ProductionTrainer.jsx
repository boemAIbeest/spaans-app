import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Eye, Mic, Play, RotateCcw, Volume2 } from 'lucide-react';
import { ModePicker, Notice, RecorderPanel, SpeechPad, TypeInput, useSpeaking, WordFeedback } from './Speaking.jsx';
import FocusShell, { Choice, SessionDone, SetupPanel, Stage, ThumbZone } from '../Layout/FocusShell.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import Collapse from '../ui/Collapse.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING, stagger, staggerItem } from '../ui/motion.js';
import WordBank from '../ui/WordBank.jsx';
import { Key, VoiceNotice, VoicePicker } from '../ui.jsx';
import { useExerciseKeys, useKeys } from '../../hooks/useKeys.js';
import { player, SLOW_RATE } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { toAudio } from '../../lib/session.js';
import { sentenceTiles } from '../../lib/text.js';
import { compareSpanish } from '../../utils/spanishCompare.js';

const SELECTIONS = [['all', 'Alle zinnen'], ['todo', 'Nog niet beheerst'], ['struggle', 'Struikelblokken']];

function ProductionExercise({ sentence, last, onNext, children }) {
  const { mode, setMode, speech, rec, notice } = useSpeaking();
  const [showNl, setShowNl] = useState(!sentence.productionPrompt);
  const [text, setText] = useState('');
  const [tiles] = useState(() => sentenceTiles(sentence).map((text, i) => ({ id: String(i), text })));
  const [built, setBuilt] = useState([]); // id's van blokjes, op volgorde
  const [checked, setChecked] = useState(null); // { input, result, spoken }
  const compareRef = useRef(null);

  useEffect(() => { if (checked) compareRef.current?.focus(); }, [checked]);

  const voiceOver = () => { rec.stopPlayback(); player.play(toAudio(sentence)); };
  const ownRecording = () => { if (rec.url) rec.play(); };

  const check = () => {
    if (checked) return;
    if (rec.status === 'recording') rec.stop(); // de opname wordt daarna vanzelf beschikbaar
    else if (rec.status === 'requesting') rec.clear();
    const input = { speak: speech.transcript, record: '', type: text, build: built.map((id) => tiles.find((t) => t.id === id).text).join(' ') }[mode].trim();
    const accepted = [sentence.es, ...(sentence.acceptedAlternatives ?? [])];
    setChecked({ input, spoken: mode === 'speak', result: input ? compareSpanish(input, accepted) : null });
    progress.practise();
    player.play(toAudio(sentence));
  };

  const next = () => {
    player.stop();
    rec.stopPlayback();
    onNext(checked?.result ? checked.result.score / 100 : null);
  };
  // Pas als er iets te controleren is, wordt controleren de hoofdknop. Tot dan is de microfoon (of het veld) dat.
  const ready = { speak: speech.status === 'done' && !!speech.transcript.trim(), record: rec.status === 'ready', type: !!text.trim(), build: built.length > 0 }[mode];
  const toggleTile = (i) => {
    const id = tiles[i]?.id;
    if (id && mode === 'build' && !checked) setBuilt(built.includes(id) ? built.filter((x) => x !== id) : [...built, id]);
  };

  useExerciseKeys({
    replay: () => checked && voiceOver(),
    slow: () => checked && player.play(toAudio(sentence), { rate: SLOW_RATE }),
    choose: toggleTile,
    enter: checked ? next : check,
  });
  useKeys({
    m: () => {
      if (checked) return;
      if (mode === 'speak') { if (speech.busy) speech.stop(); else speech.start(); return; }
      if (mode !== 'record') return;
      if (rec.status === 'recording') rec.stop(); else if (rec.status !== 'requesting') rec.start();
    },
    o: () => checked && ownRecording(),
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
            {mode === 'speak' && <SpeechPad speech={speech} keyHint />}
            {mode === 'record' && <RecorderPanel rec={rec} keyHint />}
            {mode === 'type' && <TypeInput text={text} setText={setText} onEnter={check} />}
            {mode === 'build' && <WordBank tiles={tiles} value={built} onChange={setBuilt} />}
          </section>
        ) : (
          <motion.section ref={compareRef} tabIndex={-1} variants={stagger} initial="hidden" animate="shown" className="panel space-y-5 p-5 outline-none sm:p-8" aria-label="Stap 2: vergelijk">
            <motion.div variants={staggerItem} className="rounded-2xl bg-brand-soft p-5 text-center">
              <div className="flex items-center justify-center gap-3 text-sm font-semibold text-brand">Zo kan het <ItemWaveform id={sentence.id} bars={7} className="h-6 text-brand" /></div>
              <p lang="es" className="es mt-2 text-2xl text-balance sm:text-3xl">{sentence.es}</p>
            </motion.div>
            <motion.div variants={staggerItem} className="flex flex-wrap justify-center gap-2">
              <TactileButton className="btn-plain" onClick={voiceOver}><Volume2 className="size-5" aria-hidden /> Speel voice-over <Key>Spatie</Key></TactileButton>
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
            {(sentence.literalNl || sentence.grammarTip) && (
              <motion.div variants={staggerItem} className="space-y-2 rounded-2xl bg-accent-soft p-4">
                {sentence.literalNl && <p><span className="font-semibold text-accent">Letterlijk: </span>{sentence.literalNl}</p>}
                {sentence.grammarTip && <p><span className="font-semibold text-accent">Tip: </span>{sentence.grammarTip}</p>}
              </motion.div>
            )}
            <div className="space-y-2">
              <VoiceNotice ids={[sentence.id]} />
              <VoicePicker item={sentence} />
            </div>
          </motion.section>
        )}
      </Stage>

      <ThumbZone>
        {checked ? (
          <TactileButton className="btn-primary enter min-h-14 w-full text-lg" onClick={next}>{last ? 'Afronden' : 'Volgende opdracht'} <ArrowRight className="size-5" aria-hidden /> <Key>Enter</Key></TactileButton>
        ) : ready
          ? <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={check}>Controleer &amp; vergelijk <Key>Enter</Key></TactileButton>
          : <TactileButton className="btn-plain min-h-14 w-full" onClick={check}><Eye className="size-5" aria-hidden /> Toon het voorbeeld <Key>Enter</Key></TactileButton>}
      </ThumbZone>
    </>
  );
}

export default function ProductionTrainer({ module, session }) {
  const [selection, setSelection] = useState('all');
  const [run, setRun] = useState(0);
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(false);
  const scores = useRef([]); // per opdracht 0..1, of null als er niets te vergelijken viel

  // Selectie vastleggen op het moment van kiezen, zodat de lijst niet verspringt terwijl je oefent.
  const sentences = useMemo(() => {
    const { items } = progress.get();
    return module.sentences.filter((s) => {
      const status = statusOf(items, s.id);
      return selection === 'all' || (selection === 'todo' ? status !== 'mastered' : status === 'struggle');
    });
  }, [module, selection, run, session]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { player.stop(); setPos(0); setDone(false); scores.current = []; };
  useEffect(() => { setPos(0); setDone(false); scores.current = []; }, [session]);
  const go = (step) => { player.stop(); setPos((p) => Math.min(Math.max(p + step, 0), sentences.length - 1)); };
  const onNext = (score) => {
    scores.current[pos] = score;
    if (pos >= sentences.length - 1) { player.stop(); setDone(true); } else setPos(pos + 1);
  };

  const sentence = sentences[pos];
  // Gemiddelde van wat vergeleken kon worden. Alleen opgenomen of overgeslagen telt als gedaan: dan is de score 1.
  const measured = scores.current.filter((x) => typeof x === 'number');
  const score = measured.length ? measured.reduce((a, b) => a + b, 0) / measured.length : 1;
  if (session && sentence)
    return (
      <FocusShell label={`Spreken: ${module.title}`} pos={pos + 1} done={done ? sentences.length : pos} total={sentences.length} step={done ? 'klaar' : pos} voice={false}>
        {done ? (
          <SessionDone score={score} actions={<>
            <TactileButton className="btn-primary" onClick={() => { setRun((x) => x + 1); reset(); if (selection !== 'all') setSelection('all'); }}><RotateCcw className="size-5" aria-hidden /> Opnieuw beginnen</TactileButton>
            <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
          </>}><p>Je hebt {sentences.length} {sentences.length === 1 ? 'opdracht' : 'opdrachten'} gedaan{measured.length ? `, gemiddeld ${Math.round(score * 100)}% zoals het voorbeeld` : ''}. Vrij oefenen telt mee voor je activiteit, niet voor je herhaalschema.</p></SessionDone>
        ) : (
          <motion.div key={`${run}-${sentence.id}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="flex flex-1 flex-col">
            <ProductionExercise sentence={sentence} last={pos === sentences.length - 1} onNext={onNext}>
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
    <SetupPanel icon={Mic} title="Actief spreken" text="Je krijgt een situatie of een Nederlandse zin en zegt die in het Spaans. Daarna hoor je hoe een Spaanse stem het zegt en vergelijk je zelf. Dit is vrij oefenen: het verandert niets aan je herhaalschema."
      action={sentences.length
        ? <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {sentences.length} {sentences.length === 1 ? 'opdracht' : 'opdrachten'}</TactileButton>
        : <div className="rounded-2xl bg-sunken p-4 text-center">
            <p>{selection === 'struggle' ? 'Je hebt geen struikelblokken bij de zinnen van deze module.' : selection === 'todo' ? 'Je beheerst alle zinnen van deze module.' : 'Deze module heeft nog geen zinnen om te oefenen.'}</p>
            {selection !== 'all' && <TactileButton className="btn-plain mt-3" onClick={() => { reset(); setSelection('all'); }}>Alle zinnen tonen</TactileButton>}
          </div>}>
      <Choice label="Welke opdrachten" value={selection} onChange={(v) => { reset(); setSelection(v); }} options={SELECTIONS} />
    </SetupPanel>
  );
}
