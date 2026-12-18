import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eye, MessagesSquare, Mic, Play, RotateCcw, Square, Volume2, X } from 'lucide-react';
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

// Een vaste kleur per spreker, op volgorde van verschijnen: groen, kastanjebruin en zand.
export const TONES = [
  { name: 'text-brand', bubble: 'border border-line bg-surface', avatar: 'bg-brand text-on-brand' },
  { name: 'text-accent', bubble: 'bg-accent-soft', avatar: 'bg-accent text-bg' },
  { name: 'text-ink', bubble: 'bg-sunken', avatar: 'bg-muted text-bg' },
];

export const Avatar = ({ name, tone }) => <span className={`grid size-9 shrink-0 place-items-center rounded-full font-display text-lg font-semibold ${tone.avatar}`} aria-hidden>{name[0]}</span>;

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
function Turn({ line, ms, onHold, onDone }) {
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

  return (
    <div className="enter mt-2 space-y-3 rounded-3xl border border-brand bg-surface p-4">
      <p className="flex items-center gap-2 font-bold text-brand" role="status"><Mic className="size-5" aria-hidden /> Jouw beurt: zeg de regel hardop</p>
      {!held ? (
        <>
          <div className="flex items-center gap-3">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className="h-full rounded-full bg-brand transition-[width] duration-100 ease-linear" style={{ width: `${(left / ms) * 100}%` }} />
            </div>
            <span className="w-10 text-right tabular-nums text-muted" aria-hidden>{Math.ceil(left / 1000)} s</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <TactileButton className="btn-primary min-h-14" onClick={speakNow}><Mic className="size-5" aria-hidden /> {{ speak: 'Spreek en laat controleren', record: 'Opnemen' }[mode] ?? 'Typ je regel'}</TactileButton>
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
          <TactileButton className="btn-primary min-h-14 w-full" onClick={onDone}>Luister naar het voorbeeld en ga verder</TactileButton>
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
      <h3 id="dialoog-vragen" className="text-lg font-bold">Heb je het begrepen?</h3>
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
                  let style = 'border-line hover:bg-sunken';
                  let label = null;
                  if (picked !== undefined) {
                    if (right) { style = 'border-good bg-good-soft text-good'; label = mine ? 'Goed' : 'Dit is het goede antwoord'; }
                    else if (mine) { style = 'border-bad bg-bad-soft text-bad'; label = 'Nog niet goed'; }
                    else style = 'border-line text-muted';
                  }
                  return (
                    <button key={oi} type="button" aria-disabled={picked !== undefined} onClick={() => picked === undefined && onAnswer(q.id, oi)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-4 py-2 text-left transition ${style} ${picked !== undefined ? 'cursor-default' : ''}`}>
                      <span className="min-w-0 flex-1 break-words">{opt}</span>
                      {label && (
                        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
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

function LineDetail({ line, onPlay, onSlow }) {
  return (
    <div id={`${line.lineId}-detail`} className="mt-2 space-y-3 rounded-3xl border border-line bg-surface p-4">
      <div className="flex flex-wrap gap-2">
        <TactileButton className="btn-plain" onClick={onPlay}><RotateCcw className="size-5" aria-hidden /> Speel opnieuw</TactileButton>
        <TactileButton className="btn-plain" onClick={onSlow}><Volume2 className="size-5" aria-hidden /> Langzaam (0,7×)</TactileButton>
      </div>
      <dl className="space-y-2">
        {line.literalNl && <div><dt className="text-sm text-muted">Letterlijk, woord voor woord</dt><dd>{line.literalNl}</dd></div>}
        {line.grammarNote && <div><dt className="text-sm text-muted">Let op</dt><dd>{line.grammarNote}</dd></div>}
      </dl>
    </div>
  );
}

function Session({ dialogue, mode, onNext }) {
  const { voices } = useAudioPlayer();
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

  useKeys({ Space: () => (pb.running ? pb.stop() : pb.start()) });

  const playLine = (line, options) => { pb.stop(); player.play(lineAudio(line), options); };
  const toggleLine = (line) => {
    pb.stop();
    if (openId === line.lineId) { setOpenId(null); player.stop(); return; }
    setOpenId(line.lineId);
    player.play(lineAudio(line));
  };
  const pickRole = (key) => { pb.stop(); setRole(key); };
  const voiceName = (key) => voices.find((v) => v.voiceId === speakers[key]?.voiceId)?.name;

  return (
    <FocusShell label={`Dialoog: ${dialogue.title}`} pos={pb.active >= 0 ? pb.active + 1 : listened ? lines.length : 1} done={pb.active >= 0 ? pb.active : listened ? lines.length : 0} total={lines.length} step="dialoog" voice={false}>
      <div className="w-full flex-1 pt-2 pb-4">
        <h2 className="text-2xl font-semibold">{dialogue.title}</h2>
        {dialogue.situationNl && <p className="mt-1 text-muted">{dialogue.situationNl}</p>}
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {keys.map((k) => <span key={k}><span className={`font-semibold ${toneOf(k).name}`}>{nameOf(k)}</span>{voiceName(k) ? `: stem van ${voiceName(k)}` : ''}</span>)}
        </p>

        {rolePlay && (
          <div className="panel mt-4 space-y-3 p-4">
            <p className="font-semibold">Welke rol speel jij?</p>
            <AnimatedTabs label="Jouw rol" options={keys.map((k) => ({ id: k, label: nameOf(k) }))} value={role} onChange={pickRole} />
            <p className="text-sm text-muted">Jouw regels worden niet voorgelezen. Jij spreekt ze zelf uit en hoort daarna ter controle het voorbeeld.</p>
            <Toggle checked={showMine} onChange={(v) => { pb.stop(); setShowMine(v); }}>Toon mijn tekst</Toggle>
          </div>
        )}
        {textHidden && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-sunken p-4">
            <p className="min-w-52 flex-1 text-muted">Luister eerst zonder mee te lezen. Na het luisteren volgen een paar vragen, daarna zie je de tekst.</p>
            <TactileButton className="btn-plain" onClick={() => { pb.stop(); setSkipped(true); }}><Eye className="size-5" aria-hidden /> Toon de tekst</TactileButton>
          </div>
        )}

        <ol className="mt-6 space-y-4">
          {lines.map((line, i) => {
            const tone = toneOf(line.speaker);
            const left = keys.indexOf(line.speaker) <= 0;
            const mine = isMine(line);
            const isActive = pb.active === i;
            const concealed = mine && !showMine && !pb.checked.includes(line.lineId);
            const static_ = textHidden || concealed; // geen uitklapknop: de tekst mag nog niet zichtbaar worden
            const open = openId === line.lineId && !static_;
            const bubble = `block w-full rounded-3xl px-4 py-3 text-left transition-shadow duration-300 ${left ? 'rounded-bl-md' : 'rounded-br-md'} ${tone.bubble} ${isActive ? 'shadow-float ring-2 ring-brand ring-offset-2 ring-offset-bg' : ''}`;
            const header = (
              <span className="flex min-h-6 items-center gap-2">
                <span className={`text-sm font-bold ${tone.name}`}>{nameOf(line.speaker)}</span>
                {mine && <span className="chip bg-sunken text-ink">Jij</span>}
                {(isActive || open) && <ItemWaveform id={line.lineId} bars={5} className="ml-auto h-5 text-brand" />}
              </span>
            );
            return (
              <li key={line.lineId} ref={(el) => { lineRefs.current[i] = el; }} aria-current={isActive ? 'true' : undefined}
                className={`flex items-end gap-2 ${left ? 'pr-6 sm:pr-16' : 'flex-row-reverse pl-6 sm:pl-16'}`}>
                <Avatar name={nameOf(line.speaker)} tone={tone} />
                <div className="max-w-full min-w-0 flex-1">
                  {static_ ? (
                    <div className={bubble}>
                      {header}
                      {textHidden ? (
                        <>
                          <span className="mt-2 block h-4 w-4/5 rounded-full bg-muted/25" aria-hidden />
                          <span className="sr-only">Tekst verborgen tot je het gehoord hebt</span>
                        </>
                      ) : <span className="mt-1 block text-lg break-words">{line.nl}</span>}
                    </div>
                  ) : (
                    <button type="button" className={`${bubble} min-h-12`} aria-expanded={open} onClick={() => toggleLine(line)}>
                      {header}
                      <span lang="es" className="es mt-0.5 block text-xl break-words">{line.es}</span>
                      <Collapse as="span" open={open} className="mt-2 border-t border-current/15 pt-2">{line.nl}</Collapse>
                    </button>
                  )}
                  {isActive && pb.phase === 'beurt' && <Turn key={line.lineId} line={line} ms={pb.turnMs} onHold={pb.hold} onDone={pb.endTurn} />}
                  {isActive && pb.phase === 'controle' && <p className="mt-1 text-sm text-muted" role="status">Zo klinkt het voorbeeld: vergelijk met jouw uitspraak.</p>}
                  <Collapse open={open}><LineDetail line={line} onPlay={() => playLine(line)} onSlow={() => playLine(line, { rate: SLOW_RATE })} /></Collapse>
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
        <div className="mt-1 grid auto-cols-fr grid-flow-col gap-2">
          <TactileButton className={`${listened && onNext ? 'btn-plain' : 'btn-primary'} min-h-14`} disabled={!lines.length} onClick={() => (pb.running ? pb.stop() : pb.start())}>
            {pb.running ? <><Square className="size-5 fill-current" aria-hidden /> Stop</> : <><Play className="size-5 fill-current" aria-hidden /> {listened ? 'Nog een keer' : 'Speel hele dialoog af'}</>} <Key>Spatie</Key>
          </TactileButton>
          {listened && onNext && <TactileButton className="btn-primary min-h-14" onClick={onNext}>Volgende dialoog</TactileButton>}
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
