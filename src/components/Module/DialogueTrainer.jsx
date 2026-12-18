import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Eye, MessagesSquare, Mic, Play, Square, Turtle, X } from 'lucide-react';
import { ModePicker, Notice, RecorderPanel, SpeechPad, TypeInput, useSpeaking, WordFeedback } from './Speaking.jsx';
import FocusShell, { SetupPanel, ThumbZone } from '../Layout/FocusShell.jsx';
import AnimatedTabs from '../ui/AnimatedTabs.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import Collapse from '../ui/Collapse.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Key, Toggle, useKeys, VoiceNotice } from '../ui.jsx';
import { player, SLOW_RATE, useAudioPlayer } from '../../hooks/useAudioPlayer.js';
import { progress } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { lineAudio } from '../../lib/session.js';
import { compareSpanish } from '../../utils/spanishCompare.js';

const MODES = [
  { id: 'lezen', label: 'Lezen & luisteren' },
  { id: 'puur', label: 'Eerst puur luisteren' },
  { id: 'rollen', label: 'Rollenspel' },
];

// Een vaste kleur per spreker, op volgorde van verschijnen: azulejo, terracotta op crema, en zand.
export const TONES = [
  { name: 'text-accent', bubble: 'bg-accent-soft', avatar: 'bg-accent text-bg', wave: 'text-accent' },
  { name: 'text-brand', bubble: 'bg-brand-soft', avatar: 'bg-brand text-on-brand', wave: 'text-mark' },
  { name: 'text-ink', bubble: 'bg-sunken', avatar: 'bg-muted text-bg', wave: 'text-muted' },
];

export const Avatar = ({ name, tone, size = 'size-10' }) => <span className={`grid shrink-0 place-items-center rounded-full font-display text-lg font-semibold ${size} ${tone.avatar}`} aria-hidden>{name[0]}</span>;

const wordCount = (es) => es.trim().split(/\s+/).filter(Boolean).length;

/** Hoe lang de gebruiker krijgt om een regel zelf uit te spreken (ms). Bij een trage afspeelsnelheid evenredig langer. */
function turnDuration(line) {
  const base = Math.max(2500, 1200 + 550 * wordCount(line.es));
  const rate = progress.get().settings.rate;
  return rate < 1 ? Math.round(base / rate) : base;
}

/**
 * Speelt regels na elkaar af. Elke run heeft een nummer: een callback van een eerdere run
 * (die de speler niet meer kan annuleren, bijvoorbeeld een timer) doet daardoor niets meer.
 */
function useDialoguePlayback({ lines, isMine, onComplete }) {
  const [running, setRunning] = useState(false);
  const [active, setActive] = useState(-1);
  const [phase, setPhase] = useState(null); // 'hoor' | 'beurt' | 'controle'
  const [turnMs, setTurnMs] = useState(0);
  const [checked, setChecked] = useState([]); // lineIds waarvan de controle-voice-over al is gestart
  const run = useRef(0);
  const timer = useRef(null);
  const skip = useRef(null);
  const latest = useRef({ lines, isMine, onComplete });
  useEffect(() => { latest.current = { lines, isMine, onComplete }; });

  const stop = useCallback(() => {
    run.current += 1;
    clearTimeout(timer.current);
    skip.current = null;
    player.stop();
    setRunning(false);
    setActive(-1);
    setPhase(null);
    setTurnMs(0);
  }, []);

  const start = useCallback(() => {
    clearTimeout(timer.current);
    player.stop();
    const id = ++run.current;
    setRunning(true);
    setChecked([]);
    setTurnMs(0);

    const step = (i) => {
      if (id !== run.current) return;
      const { lines: all, isMine: mine, onComplete: done } = latest.current;
      if (i >= all.length) {
        setRunning(false);
        setActive(-1);
        setPhase(null);
        done();
        return;
      }
      const line = all[i];
      const next = all[i + 1];
      setActive(i);
      const advance = () => {
        if (id !== run.current) return;
        timer.current = setTimeout(() => step(i + 1), next ? (next.speaker !== line.speaker ? 600 : 350) : 0);
      };
      if (!mine(line)) {
        setPhase('hoor');
        player.play(lineAudio(line), { onEnd: advance });
        return;
      }
      let ended = false;
      const endTurn = () => {
        if (ended || id !== run.current) return;
        ended = true;
        clearTimeout(timer.current);
        skip.current = null;
        setTurnMs(0);
        setChecked((c) => [...c, line.lineId]);
        setPhase('controle');
        player.play(lineAudio(line), { onEnd: advance });
      };
      const ms = turnDuration(line);
      setPhase('beurt');
      setTurnMs(ms);
      skip.current = endTurn;
      timer.current = setTimeout(endTurn, ms);
    };
    step(0);
  }, []);

  // Bij verlaten van het scherm alles stilzetten. Ook onder StrictMode (mount, cleanup, mount) veilig.
  useEffect(() => () => {
    run.current += 1;
    clearTimeout(timer.current);
    player.stop();
  }, []);

  return { running, active, phase, turnMs, checked, start, stop, hold: () => clearTimeout(timer.current), endTurn: () => skip.current?.() };
}

/** Jouw beurt in het rollenspel. De tijd loopt, tot je kiest om gecontroleerd te praten, op te nemen of te typen. */
function Turn({ line, ms, who, tone, onHold, onDone }) {
  const [held, setHeld] = useState(false);
  const [left, setLeft] = useState(ms);
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(null);
  const { mode, setMode, speech, rec, notice } = useSpeaking();
  useEffect(() => {
    if (held) return undefined;
    const t0 = performance.now();
    const id = setInterval(() => setLeft(Math.max(0, ms - (performance.now() - t0))), 100);
    return () => clearInterval(id);
  }, [ms, held]);

  const hold = () => { onHold(); setHeld(true); };
  // Meteen in dezelfde tik starten: iOS geeft de microfoon alleen dan vrij.
  const speakNow = () => { hold(); if (mode === 'speak') speech.start(); else if (mode === 'record') rec.start(); };
  const input = mode === 'speak' ? (speech.status === 'done' ? speech.transcript : '') : mode === 'type' ? typed ?? '' : '';
  const answered = !!input || (mode === 'record' && rec.status === 'ready');

  return (
    <div className="enter mt-2 space-y-4 rounded-3xl border-2 border-brand bg-surface p-4 shadow-float">
      <div className="flex items-center gap-3">
        <Avatar name={who} tone={tone} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-semibold text-brand">Jouw beurt</p>
          <p className="text-sm text-muted">Zeg je regel als {who} hardop</p>
        </div>
        {!held && <span className="font-mono text-sm text-muted tabular-nums" aria-hidden>{Math.ceil(left / 1000)} s</span>}
      </div>
      {!held ? (
        <>
          <div className="h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
            <div className="h-full rounded-full bg-mark transition-[width] duration-100 ease-linear" style={{ width: `${(left / ms) * 100}%` }} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <TactileButton className="btn-primary min-h-14" onClick={speakNow}><Mic className="size-5" aria-hidden /> {{ speak: 'Spreek en controleer', record: 'Opnemen' }[mode] ?? 'Typ je regel'}</TactileButton>
            <TactileButton className="btn-plain min-h-14" onClick={onDone}><Check className="size-5" aria-hidden /> Klaar met spreken</TactileButton>
          </div>
        </>
      ) : (
        <>
          <ModePicker mode={mode} setMode={(m) => { setTyped(null); setMode(m); }} modes={['speak', 'record', 'type'].filter((m) => m !== 'speak' || speech.supported)} />
          <Notice>{notice}</Notice>
          {mode === 'speak' && <SpeechPad speech={speech} />}
          {mode === 'record' && <RecorderPanel rec={rec} />}
          {mode === 'type' && <><TypeInput text={text} setText={setText} onEnter={() => setTyped(text.trim())} /><TactileButton className="btn-plain w-full" disabled={!text.trim()} onClick={() => setTyped(text.trim())}>Controleer</TactileButton></>}
          {input && <WordFeedback result={compareSpanish(input, [line.es])} input={input} spoken={mode === 'speak'} />}
          <TactileButton className={`${answered ? 'btn-primary' : 'btn-plain'} min-h-14 w-full`} onClick={onDone}>Luister naar het voorbeeld en ga verder</TactileButton>
        </>
      )}
    </div>
  );
}

function Questions({ questions, answers, onAnswer, intro }) {
  const done = questions.every((q) => answers[q.id] !== undefined);
  const score = questions.filter((q) => answers[q.id] === q.answerIndex).length;
  return (
    <section className="panel enter mt-6 p-4 sm:p-5" aria-labelledby="dialoog-vragen">
      <h3 id="dialoog-vragen" className="font-display text-xl font-semibold">Heb je het begrepen?</h3>
      {intro && <p className="mt-1 text-muted">{intro}</p>}
      <div className="mt-3 space-y-5">
        {questions.map((q, qi) => {
          const picked = answers[q.id];
          return (
            <div key={q.id} role="group" aria-labelledby={`${q.id}-vraag`}>
              <p id={`${q.id}-vraag`} className="font-semibold">{qi + 1}. {q.questionNl}</p>
              <div className="mt-2 grid gap-2">
                {q.options.map((opt, oi) => {
                  const right = oi === q.answerIndex;
                  const mine = picked === oi;
                  let style = 'border-control bg-surface hover:bg-sunken';
                  let label = null;
                  if (picked !== undefined) {
                    if (right) { style = 'border-good bg-good-soft text-good'; label = mine ? 'Goed' : 'Dit is het goede antwoord'; }
                    else if (mine) { style = 'border-bad bg-bad-soft text-bad'; label = 'Nog niet goed'; }
                    else style = 'border-line text-muted';
                  }
                  return (
                    <button key={oi} type="button" aria-disabled={picked !== undefined} onClick={() => picked === undefined && onAnswer(q.id, oi)}
                      className={`flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-2xl border px-4 py-2.5 text-left transition ${style} ${picked !== undefined ? 'cursor-default' : ''}`}>
                      <span className="min-w-0 flex-1 basis-36 break-words">{opt}</span>
                      {label && (
                        <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-semibold">
                          {right ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />} {label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {done && <p className="mt-4 font-bold" role="status">{score} van {questions.length} goed</p>}
    </section>
  );
}

/** Kleine afspeelknop met golfvorm, rechtsboven in elke regel. */
function LinePlay({ line, tone, playing, onClick }) {
  return (
    <TactileButton className="-my-1.5 -mr-2 ml-auto flex h-12 shrink-0 items-center gap-2 rounded-full pr-3 pl-1 hover:bg-surface/70" onClick={onClick}
      aria-label={playing ? `Stop de regel van ${line.speakerName}` : `Speel de regel van ${line.speakerName}`}>
      <span className={`grid size-9 place-items-center rounded-full bg-surface ${tone.name}`}>
        {playing ? <Square className="size-3.5 fill-current" aria-hidden /> : <Play className="ml-0.5 size-4 fill-current" aria-hidden />}
      </span>
      <ItemWaveform id={line.lineId} bars={5} className={`h-4 ${tone.wave}`} />
    </TactileButton>
  );
}

/** Vertaling onder de Spaanse regel: eerst wazig, tik om te tonen (of V voor alles). */
function Translation({ text, shown, onToggle }) {
  return (
    <button type="button" aria-pressed={shown} onClick={onToggle}
      className="group -mx-1 mt-1 block min-h-10 w-[calc(100%+0.5rem)] rounded-xl px-1 text-left text-muted">
      <span className="sr-only">{shown ? 'Vertaling, tik om te verbergen: ' : 'Vertaling verborgen, tik om te tonen'}</span>
      <span aria-hidden={!shown} className={`block transition-[filter,opacity] duration-300 ${shown ? '' : 'blur-[6px] select-none group-hover:opacity-70'}`}>{text}</span>
    </button>
  );
}

function LineDetail({ line, onSlow }) {
  return (
    <div className="space-y-3 pt-2 text-[0.95rem]">
      <dl className="space-y-2">
        {line.literalNl && <div><dt className="text-sm font-semibold text-muted">Letterlijk, woord voor woord</dt><dd>{line.literalNl}</dd></div>}
        {line.grammarNote && <div><dt className="text-sm font-semibold text-muted">Let op</dt><dd>{line.grammarNote}</dd></div>}
      </dl>
      <TactileButton className="btn-plain min-h-12 bg-surface" onClick={onSlow}><Turtle className="size-5" aria-hidden /> Langzaam horen</TactileButton>
    </div>
  );
}

function Session({ dialogue, mode, onNext }) {
  const audio = useAudioPlayer();
  const { voices } = audio;
  const speakers = dialogue.speakers ?? {};
  const lines = dialogue.lines ?? [];
  const questions = dialogue.comprehensionQuestions ?? [];
  const keys = [...new Set([...Object.keys(speakers), ...lines.map((l) => l.speaker)])];
  const toneOf = (key) => TONES[Math.max(0, keys.indexOf(key)) % TONES.length];
  const nameOf = (key) => speakers[key]?.name ?? key;

  const [role, setRole] = useState(keys.includes('B') ? 'B' : keys[1] ?? keys[0]);
  const [showMine, setShowMine] = useState(true);
  const [listened, setListened] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [answers, setAnswers] = useState({});
  const [openId, setOpenId] = useState(null);
  const [allNl, setAllNl] = useState(false);
  const [shownNl, setShownNl] = useState(() => new Set());
  const lineRefs = useRef([]);

  const rolePlay = mode === 'rollen';
  const isMine = (line) => rolePlay && line.speaker === role;
  const pb = useDialoguePlayback({ lines, isMine, onComplete: () => { setListened(true); progress.practise(); } });

  const answered = questions.every((q) => answers[q.id] !== undefined);
  const revealed = skipped || (listened && (questions.length === 0 || answered));
  const textHidden = mode === 'puur' && !revealed;

  useEffect(() => {
    if (pb.active < 0) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    lineRefs.current[pb.active]?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, [pb.active]);

  const toggleAll = () => { setAllNl(!allNl); setShownNl(new Set()); };
  useKeys({ Space: () => (pb.running ? pb.stop() : pb.start()), v: () => !textHidden && toggleAll() });

  const playLine = (line, options) => { pb.stop(); player.play(lineAudio(line), options); };
  const isPlaying = (line) => !pb.running && audio.id === line.lineId && ['loading', 'playing', 'waiting'].includes(audio.status);
  const tapPlay = (line) => (isPlaying(line) ? player.stop() : playLine(line));
  const nlShown = (line) => allNl !== shownNl.has(line.lineId);
  const toggleNl = (line) => setShownNl((s) => { const n = new Set(s); if (!n.delete(line.lineId)) n.add(line.lineId); return n; });
  const pickRole = (key) => { pb.stop(); setRole(key); };
  const voiceName = (key) => voices.find((v) => v.voiceId === speakers[key]?.voiceId)?.name;
  const activeLine = lines[pb.active];
  const status = !pb.running || !activeLine ? null
    : pb.phase === 'beurt' ? { mine: true, text: 'Jouw beurt: zeg je regel hardop' }
    : pb.phase === 'controle' ? { text: 'Zo klinkt het voorbeeld' }
    : { text: `${nameOf(activeLine.speaker)} spreekt` };

  return (
    <FocusShell label={`Dialoog: ${dialogue.title}`} pos={pb.active >= 0 ? pb.active + 1 : listened ? lines.length : 1} done={pb.active >= 0 ? pb.active : listened ? lines.length : 0} total={lines.length} step="dialoog" voice={false}>
      <div className="w-full flex-1 pt-2 pb-4">
        <h2 className="text-3xl font-semibold">{dialogue.title}</h2>
        {dialogue.situationNl && <p className="mt-2 text-lg text-muted">{dialogue.situationNl}</p>}
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2" aria-label="Wie spreken er">
          {keys.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <Avatar name={nameOf(k)} tone={toneOf(k)} size="size-8" />
              <span className="leading-tight"><span className={`block font-semibold ${toneOf(k).name}`}>{nameOf(k)}{rolePlay && k === role ? ' (jij)' : ''}</span>
                {voiceName(k) && <span className="block text-xs text-muted">stem van {voiceName(k)}</span>}</span>
            </li>
          ))}
        </ul>

        {rolePlay && (
          <div className="panel mt-5 space-y-3 p-4 sm:p-5">
            <p className="font-display text-lg font-semibold">Jij speelt {nameOf(role)}</p>
            <AnimatedTabs label="Jouw rol" options={keys.map((k) => ({ id: k, label: nameOf(k) }))} value={role} onChange={pickRole} />
            <p className="text-sm text-muted">Jouw regels worden niet voorgelezen. Je zegt ze zelf en hoort daarna het voorbeeld ter controle.</p>
            <Toggle checked={showMine} onChange={(v) => { pb.stop(); setShowMine(v); }}>Toon mijn tekst</Toggle>
          </div>
        )}
        {textHidden ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-sunken p-4">
            <p className="min-w-52 flex-1 text-muted">Luister eerst zonder mee te lezen. Na het luisteren volgen een paar vragen, daarna zie je de tekst.</p>
            <TactileButton className="btn-plain" onClick={() => { pb.stop(); setSkipped(true); }}><Eye className="size-5" aria-hidden /> Toon de tekst</TactileButton>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 border-y border-line">
            <Toggle checked={allNl} onChange={toggleAll}>Alle vertalingen tonen</Toggle>
            <span className="hidden text-sm text-muted keys:inline">of druk op <Key>V</Key></span>
          </div>
        )}

        <ol className="mt-6 space-y-4">
          {lines.map((line, i) => {
            const tone = toneOf(line.speaker);
            const left = keys.indexOf(line.speaker) <= 0;
            const mine = isMine(line);
            const isActive = pb.active === i;
            const concealed = mine && !showMine && !pb.checked.includes(line.lineId);
            const static_ = textHidden || concealed; // de Spaanse tekst mag nog niet zichtbaar worden
            const hasDetail = !static_ && (line.literalNl || line.grammarNote);
            const open = openId === line.lineId && hasDetail;
            const turn = isActive && pb.phase === 'beurt';
            const named = { ...line, speakerName: nameOf(line.speaker) };
            return (
              <li key={line.lineId} ref={(el) => { lineRefs.current[i] = el; }} aria-current={isActive ? 'true' : undefined}
                className={`flex items-start gap-2.5 ${left ? 'pr-4 sm:pr-16' : 'flex-row-reverse pl-4 sm:pl-16'}`}>
                <Avatar name={nameOf(line.speaker)} tone={tone} />
                <div className="max-w-full min-w-0 flex-1">
                  <div className={`rounded-3xl px-4 pt-3 pb-2 transition-shadow duration-300 ${left ? 'rounded-tl-md' : 'rounded-tr-md'} ${tone.bubble} ${isActive ? 'shadow-card ring-2 ring-mark/70' : ''}`}>
                    <div className="flex min-h-9 items-center gap-2">
                      <span className={`text-sm font-bold ${tone.name}`}>{nameOf(line.speaker)}</span>
                      {mine && <span className="chip bg-surface text-ink">Jij</span>}
                      {!static_ && <LinePlay line={named} tone={tone} playing={isPlaying(line)} onClick={() => tapPlay(line)} />}
                    </div>
                    {textHidden ? (
                      <>
                        <span className="my-3 block h-4 w-4/5 rounded-full bg-muted/25" aria-hidden />
                        <span className="sr-only">Tekst verborgen tot je het gehoord hebt</span>
                      </>
                    ) : concealed ? (
                      <p className="mt-1 pb-1 text-lg break-words"><span className="sr-only">Zeg in het Spaans: </span>{line.nl}</p>
                    ) : (
                      <>
                        <p lang="es" className="es mt-0.5 text-xl break-words">{line.es}</p>
                        <Translation text={line.nl} shown={nlShown(line)} onToggle={() => toggleNl(line)} />
                        {hasDetail && (
                          <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : line.lineId)}
                            className="-ml-1 flex min-h-10 items-center gap-1 rounded-xl px-1 text-sm font-semibold text-muted hover:text-ink">
                            Uitleg <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
                          </button>
                        )}
                        {hasDetail && <Collapse open={open}><div className="pb-3"><LineDetail line={line} onSlow={() => playLine(line, { rate: SLOW_RATE })} /></div></Collapse>}
                      </>
                    )}
                  </div>
                  {turn && <Turn key={line.lineId} line={line} who={nameOf(line.speaker)} tone={tone} ms={pb.turnMs} onHold={pb.hold} onDone={pb.endTurn} />}
                  {isActive && pb.phase === 'controle' && <p className="mt-1.5 px-2 text-sm text-muted">Zo klinkt het voorbeeld: vergelijk met jouw uitspraak.</p>}
                </div>
              </li>
            );
          })}
        </ol>

        {listened && questions.length > 0 && (
          <Questions questions={questions} answers={answers} onAnswer={(id, i) => setAnswers((a) => ({ ...a, [id]: i }))}
            intro={textHidden ? 'Beantwoord de vragen en de tekst verschijnt.' : null} />
        )}
      </div>
      <ThumbZone>
        <VoiceNotice ids={lines.map((l) => l.lineId)} />
        <p className={`mb-2 flex min-h-6 items-center justify-center gap-2 text-sm font-semibold ${status?.mine ? 'text-brand' : 'text-muted'}`} role="status">
          {status && (status.mine ? <Mic className="size-4" aria-hidden /> : <ItemWaveform id={activeLine.lineId} bars={4} className="h-3.5 text-mark" />)}
          {status?.text}
        </p>
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          <TactileButton className={`${(listened && onNext) || status?.mine ? 'btn-plain' : 'btn-primary'} min-h-14`} disabled={!lines.length} onClick={() => (pb.running ? pb.stop() : pb.start())}>
            {pb.running ? <><Square className="size-5 fill-current" aria-hidden /> Stop</> : <><Play className="size-5 fill-current" aria-hidden /> {listened ? 'Opnieuw' : rolePlay ? 'Start het rollenspel' : 'Speel hele dialoog af'}</>} <Key>Spatie</Key>
          </TactileButton>
          {listened && onNext && !pb.running && <TactileButton className="btn-primary min-h-14 px-3" onClick={onNext}>Volgende dialoog</TactileButton>}
        </div>
      </ThumbZone>
    </FocusShell>
  );
}

export default function DialogueTrainer({ module, session }) {
  const dialogues = module.dialogues ?? [];
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState('lezen');
  const dialogue = dialogues[index];

  if (!dialogue)
    return <SetupPanel icon={MessagesSquare} title="Nog geen dialogen" text="Deze module heeft nog geen dialogen. Probeer ondertussen de woorden of de zinnen."
      action={session && <TactileButton className="btn-primary" onClick={closeSession}>Terug naar de module</TactileButton>} />;

  // De key zorgt dat wisselen van dialoog of oefenvorm alles stopt en leegmaakt.
  if (session) return <Session key={`${dialogue.id}:${mode}`} dialogue={dialogue} mode={mode} onNext={index < dialogues.length - 1 ? () => { window.scrollTo(0, 0); setIndex(index + 1); } : null} />;

  return (
    <SetupPanel icon={MessagesSquare} title="Dialogen" text="Kies hoe je wilt oefenen en tik daarna op een gesprek. Dit is vrij oefenen: het verandert niets aan je herhaalschema.">
      <AnimatedTabs stacked label="Oefenvorm" options={MODES} value={mode} onChange={setMode} />
      <ul className="space-y-3">
        {dialogues.map((d, i) => (
          <li key={d.id}>
            <TactileButton className="option flex w-full items-center gap-4 p-4 hover:border-brand" onClick={() => { setIndex(i); openSession(); }}>
              <span className="min-w-0 flex-1"><span className="block font-display text-xl font-semibold">{d.title}</span><span className="mt-1 block text-sm text-muted">{d.situationNl}</span></span>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-on-brand"><Play className="ml-0.5 size-5 fill-current" aria-hidden /></span>
            </TactileButton>
          </li>
        ))}
      </ul>
    </SetupPanel>
  );
}
