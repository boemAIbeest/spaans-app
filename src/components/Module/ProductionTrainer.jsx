import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Play, Volume2 } from 'lucide-react';
import { ModePicker, Notice, RecorderPanel, SpeechPad, TypeInput, useSpeaking, WordFeedback } from './Speaking.jsx';
import { GradeBar, Key, RatePicker, VoiceNotice, VoicePicker, useKeys, useScrollOnChange } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf } from '../../hooks/useProgress.js';
import { productionId, toAudio } from '../../lib/session.js';
import { sentenceTiles } from '../../lib/text.js';
import { compareSpanish } from '../../utils/spanishCompare.js';

const GRADE_KEYS = ['again', 'hard', 'good', 'easy'];
const SELECTIONS = { all: 'Alle zinnen', todo: 'Nog niet geoefend', difficult: 'Moeilijk' };
function TileBuilder({ tiles, built, setBuilt }) {
  const free = tiles.map((t, i) => [t, i]).filter(([, i]) => !built.includes(i));
  return (
    <div>
      <div className="flex min-h-16 flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-line p-2" aria-label="Jouw zin" role="group">
        {built.length === 0 && <span className="px-1 text-muted">Tik de blokjes in de goede volgorde.</span>}
        {built.map((i) => (
          <button key={i} type="button" lang="es" aria-label={`${tiles[i]}, haal uit je zin`} onClick={() => setBuilt(built.filter((x) => x !== i))}
            className="min-h-12 rounded-lg bg-brand-soft px-3 text-lg font-semibold text-brand hover:brightness-95 dark:hover:brightness-125">{tiles[i]}</button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {free.map(([t, i]) => (
          <button key={i} type="button" lang="es" onClick={() => setBuilt([...built, i])}
            className="min-h-12 rounded-lg border border-line bg-surface px-3 text-lg font-semibold hover:bg-sunken">{t}</button>
        ))}
      </div>
      {built.length > 0 && <button type="button" className="mt-3 min-h-12 font-medium text-brand underline-offset-4 hover:underline" onClick={() => setBuilt([])}>Alles wissen</button>}
    </div>
  );
}

export function ProductionExercise({ sentence, onGrade }) {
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
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="panel p-5 sm:p-8" aria-label="Opdracht">
        {prompt ? (
          <>
            <p className="font-display text-2xl leading-snug font-bold text-balance sm:text-3xl">{prompt}</p>
            {showNl
              ? <p className="enter mt-4 rounded-xl bg-sunken p-3 text-lg"><span className="text-sm text-muted">Nederlands: </span>{sentence.nl}</p>
              : <button type="button" className="btn-plain mt-4" onClick={() => setShowNl(true)}><Eye className="size-5" aria-hidden /> Toon de Nederlandse zin</button>}
          </>
        ) : (
          <>
            <p className="text-lg text-muted">Zeg in het Spaans:</p>
            <p className="mt-1 font-display text-2xl leading-snug font-bold text-balance sm:text-3xl">{sentence.nl}</p>
          </>
        )}
      </section>

      {!checked ? (
        <>
          <section className="panel space-y-5 p-5 sm:p-6" aria-label="Stap 1: zeg het">
            <h3 className="font-bold">Stap 1: zeg het hardop</h3>
            <ModePicker mode={mode} setMode={setMode} modes={['speak', 'record', 'type', 'build'].filter((m) => m !== 'speak' || speech.supported)} />
            <Notice>{notice}</Notice>
            {mode === 'speak' && <SpeechPad speech={speech} />}
            {mode === 'record' && <RecorderPanel rec={rec} />}
            {mode === 'type' && <TypeInput text={text} setText={setText} onEnter={check} />}
            {mode === 'build' && <TileBuilder tiles={tiles} built={built} setBuilt={setBuilt} />}
          </section>
          <button type="button" className="btn-primary min-h-14 w-full text-lg" onClick={check}>Controleer &amp; Vergelijk <Key>Enter</Key></button>
          <p className="hidden justify-center gap-4 text-sm text-muted md:flex"><span><Key>M</Key> opnemen of stoppen</span><span><Key>Enter</Key> controleren</span></p>
        </>
      ) : (
        <>
          <section ref={compareRef} tabIndex={-1} className="panel enter space-y-5 p-5 outline-none sm:p-8" aria-label="Stap 2: vergelijk">
            <h3 className="font-bold">Stap 2: vergelijk</h3>
            <div className="flex flex-wrap gap-2">
              {rec.url && <button type="button" className="btn-plain" onClick={() => (rec.playing ? rec.stopPlayback() : ownRecording())}><Play className="size-5 fill-current" aria-hidden /> Speel mijn opname <Key>O</Key></button>}
              <button type="button" className="btn-plain" onClick={voiceOver}><Volume2 className="size-5" aria-hidden /> Speel voice-over <Key>R</Key></button>
              {rec.url && <button type="button" className="btn-plain" onClick={() => rec.play(() => player.play(toAudio(sentence)))}>Speel na elkaar</button>}
            </div>
            {rec.status === 'recording' && <p className="text-sm text-muted" role="status">Je opname wordt nog afgerond.</p>}

            <div className="rounded-xl bg-brand-soft p-4">
              <p className="text-sm text-muted">Zo kan het</p>
              <p lang="es" className="mt-1 font-display text-2xl leading-snug font-bold text-balance sm:text-3xl">{sentence.es}</p>
            </div>

            {checked.result
              ? <WordFeedback {...checked} />
              : <p className="text-muted">Luister naar de voice-over en vergelijk die zelf met wat je zei.</p>}

            {!!sentence.acceptedAlternatives?.length && (
              <div>
                <p className="font-semibold">Ook goed:</p>
                <ul className="mt-1 space-y-1">{sentence.acceptedAlternatives.map((a) => <li key={a} lang="es" className="text-lg">{a}</li>)}</ul>
              </div>
            )}

            <div className="space-y-1 rounded-xl bg-sunken p-4 text-sm">
              {sentence.literalNl && <p><span className="font-semibold">Letterlijk: </span><span className="text-muted">{sentence.literalNl}</span></p>}
              {sentence.grammarTip && <p><span className="font-semibold">Tip: </span><span className="text-muted">{sentence.grammarTip}</span></p>}
            </div>

            <div className="space-y-2">
              <VoiceNotice ids={[sentence.id]} />
              <VoicePicker item={sentence} />
              <div className="flex justify-center"><RatePicker /></div>
            </div>
          </section>

          <section className="panel enter p-5 sm:p-6" aria-label="Stap 3: beoordeel">
            <h3 className="mb-3 text-center font-bold">Stap 3: hoe vloeiend kwam het eruit?</h3>
            <GradeBar id={productionId(sentence.id)} onGrade={grade} />
          </section>
        </>
      )}
    </div>
  );
}

export default function ProductionTrainer({ module }) {
  const [selection, setSelection] = useState('all');
  const [run, setRun] = useState(0);
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(false);
  const top = useScrollOnChange(pos);

  // Selectie vastleggen op het moment van kiezen, zodat de lijst niet verspringt terwijl je oefent.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sentences = useMemo(() => {
    const { items } = progress.get();
    return module.sentences.filter((s) => {
      const status = statusOf(items, productionId(s.id));
      return selection === 'all' || (selection === 'todo' ? status === 'new' : status === 'difficult');
    });
  }, [module, selection, run]);

  const reset = () => { player.stop(); setPos(0); setDone(false); };
  const go = (step) => { player.stop(); setPos((p) => Math.min(Math.max(p + step, 0), sentences.length - 1)); };
  const onGrade = (g) => {
    progress.grade(productionId(sentences[pos].id), g);
    if (pos >= sentences.length - 1) { player.stop(); setDone(true); } else setPos(pos + 1);
  };

  const sentence = sentences[pos];
  return (
    <>
      <p className="mx-auto mb-4 max-w-2xl text-center text-muted">Je krijgt een situatie of een Nederlandse zin en zegt die in het Spaans. Daarna hoor je hoe een Spaanse stem het zegt en vergelijk je zelf.</p>
      <div className="mb-6 flex justify-center">
        <label><span className="sr-only">Selectie</span>
          <select className="field" value={selection} onChange={(e) => { reset(); setSelection(e.target.value); }}>
            {Object.entries(SELECTIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>

      {!sentences.length ? (
        <div className="panel mx-auto max-w-2xl p-10 text-center">
          <p className="text-lg">{selection === 'difficult' ? 'Je hebt nog geen spreekopdrachten als moeilijk beoordeeld.' : selection === 'todo' ? 'Je hebt alle spreekopdrachten van deze module al geoefend.' : 'Deze module heeft nog geen zinnen om te oefenen.'}</p>
          {selection !== 'all' && <button type="button" className="btn-plain mt-4" onClick={() => { reset(); setSelection('all'); }}>Alle zinnen tonen</button>}
        </div>
      ) : done ? (
        <div className="panel enter mx-auto max-w-2xl p-8 text-center sm:p-10">
          <h2 className="text-2xl font-bold">Klaar met deze opdrachten</h2>
          <p className="mt-2 text-muted">Je hebt {sentences.length} {sentences.length === 1 ? 'opdracht' : 'opdrachten'} gedaan. Je beoordelingen bepalen wanneer ze terugkomen.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn-primary" onClick={() => { setRun((r) => r + 1); reset(); }}>Opnieuw beginnen</button>
            <a href="#/beginner" className="btn-plain">Naar het overzicht</a>
          </div>
        </div>
      ) : (
        <div ref={top} className="mx-auto max-w-3xl scroll-mt-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <button type="button" className="btn-plain" disabled={pos === 0} onClick={() => go(-1)}><ChevronLeft className="size-5" aria-hidden /> Vorige</button>
            <p className="text-center text-sm text-muted tabular-nums" aria-live="polite">Opdracht {pos + 1} van {sentences.length}</p>
            <button type="button" className="btn-plain" disabled={pos === sentences.length - 1} onClick={() => go(1)}>Volgende <ChevronRight className="size-5" aria-hidden /></button>
          </div>
          <ProductionExercise key={`${selection}-${run}-${sentence.id}`} sentence={sentence} onGrade={onGrade} />
        </div>
      )}
    </>
  );
}
