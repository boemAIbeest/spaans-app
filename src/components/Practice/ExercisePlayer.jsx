import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleAlert, Lightbulb, RotateCcw, Turtle, Volume2 } from 'lucide-react';
import FeedbackDrawer, { Diff } from './FeedbackDrawer.jsx';
import { ShellFooter } from '../Layout/FocusShell.jsx';
import AccentBar, { insertAt } from '../ui/AccentBar.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import OptionGrid from '../ui/OptionGrid.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import WordBank from '../ui/WordBank.jsx';
import { SPRING } from '../ui/motion.js';
import { Key, VoiceNotice } from '../ui.jsx';
import { useAttempt } from '../../hooks/useAttempt.js';
import { player, SLOW_RATE } from '../../hooks/useAudioPlayer.js';
import { useExerciseKeys } from '../../hooks/useKeys.js';
import { useProgress } from '../../hooks/useProgress.js';
import { checkExercise } from '../../lib/exercises.js';

const PASSED = ['correct', 'accent'];
const size = (s) => (s.length > 70 ? 'text-2xl' : s.length > 28 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl');

/** Vorige regel uit de dialoog, zodat je weet waar je op antwoordt. */
const Context = ({ name, es, nl }) => (
  <div className="mx-auto mb-5 max-w-lg rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3 text-left">
    <p className="text-sm font-semibold text-brand">{name} zegt:</p>
    <p lang="es" className="es text-lg">{es}</p>
    {nl && <p className="text-sm text-muted">{nl}</p>}
  </div>
);

/** Zin met een gat, zo breed als de langste optie. Spaties en leestekens zitten al in before en after. */
const Cloze = ({ cloze, word, width }) => (
  <p lang="es" className="es text-2xl text-balance sm:text-3xl">
    {cloze.before}<span style={{ minWidth: `${width > 1 ? width + 1 : 1}ch` }} className={`inline-block border-b-2 text-center ${word ? 'border-brand text-brand' : 'border-muted'}`}>{word ?? <><span aria-hidden>&nbsp;</span><span lang="nl" className="sr-only">leeg vak</span></>}</span>{cloze.after}
  </p>
);

/**
 * Eén beurt: oefening, controle en uitslag. De app bepaalt zelf hoe het ging.
 * onResult(attempt) legt de poging vast en geeft de uitkomst van progress.attempt terug; daarna volgt onContinue().
 * Geef per beurt een nieuwe `key` mee, en zet hem in een FocusShell: de knoppen komen in de balk onderaan.
 */
export default function ExercisePlayer({ exercise, run, onResult, onContinue, children }) {
  const { settings } = useProgress();
  const task = run.queue[0];
  const copy = !!task.copy;
  const mode = exercise.mode;
  const turn = useAttempt(exercise, { redemption: !!task.redemption, micro: !!task.micro });
  const [answer, setAnswer] = useState(mode === 'tiles' ? [] : mode === 'typing' ? '' : null);
  const [hints, setHints] = useState([]);
  const [retry, setRetry] = useState(null); // uitslag van een bijna goed antwoord: je mag het nog één keer proberen
  const [final, setFinal] = useState(null); // { result, outcome }
  const input = useRef(null);
  const closing = useRef(false);

  const { audio } = exercise;
  const open = !!audio && (exercise.audioFirst || !!exercise.promptEs); // anders verklapt de stem het antwoord
  const canHear = open || (!!audio && !!final);
  useEffect(() => {
    if (audio && exercise.audioFirst) player.play(audio);
    if (mode === 'typing' && window.matchMedia?.('(pointer: fine)').matches) input.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- alleen bij het begin van de beurt

  const replay = () => { if (canHear) player.play(audio); };
  const slow = () => {
    if (!canHear) return;
    if (!final) turn.slow();
    player.play(audio, { rate: SLOW_RATE });
  };

  const close = (result, passed) => {
    closing.current = true;
    if (!passed) turn.miss();
    const outcome = onResult(turn.finish(passed));
    setFinal({ result, outcome });
    if (audio && settings.autoplay) player.play(audio);
  };
  const empty = answer === null || answer.length === 0 || (mode === 'typing' && !answer.trim());
  const check = () => {
    if (closing.current || empty) return;
    const result = checkExercise(exercise, answer);
    if (PASSED.includes(result.verdict)) return close(result, true);
    if (result.verdict === 'almost' && !retry) {
      turn.miss();
      setRetry(result);
      input.current?.focus({ preventScroll: true });
      return undefined;
    }
    return close(result, false);
  };
  const giveUp = () => {
    if (!closing.current) close({ verdict: 'wrong', given: '', expected: exercise.target, diff: [], message: 'Geen probleem. Bekijk het antwoord, deze komt straks terug.' }, false);
  };
  const next = () => {
    if (!final || closing.current === 'klaar') return;
    closing.current = 'klaar'; // nooit twee keer doorgaan vanuit dezelfde beurt
    player.stop();
    onContinue();
  };

  const options = exercise.options ?? [];
  const tiles = exercise.tiles ?? [];
  const choose = (i) => {
    if (final) return;
    if (mode === 'tiles') {
      const id = tiles[i]?.id;
      if (id !== undefined) setAnswer(answer.includes(id) ? answer.filter((x) => x !== id) : [...answer, id]);
    } else if (options[i]) setAnswer(options[i].id);
  };
  useExerciseKeys({ replay, slow, choose: mode === 'typing' ? null : choose, enter: final ? next : check });

  const openHint = (i) => { if (!hints.includes(i)) { turn.hint(); setHints([...hints, i]); } };
  const word = exercise.cloze && options.find((o) => o.id === (final ? exercise.correctId : answer))?.text;

  return (
    <>
      <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="w-full pt-2 pb-6 sm:pt-[6dvh]">
        {children}
        <h2 className="text-center text-lg font-semibold text-balance">{exercise.instruction}</h2>

        <div className="py-5 text-center">
          {exercise.context && <Context {...exercise.context} />}
          {open && (
            <div className="mb-4 flex items-center justify-center gap-3">
              <TactileButton className={`btn-plain min-h-14 rounded-full px-5 ${exercise.audioFirst ? 'text-lg' : ''}`} aria-label="Opnieuw horen" onClick={replay}>
                <Volume2 className="size-6" aria-hidden /><ItemWaveform id={audio.id} bars={exercise.audioFirst ? 9 : 5} className="h-7 text-brand" />
              </TactileButton>
              <TactileButton className="btn-plain btn-icon size-14 rounded-full" aria-label="Langzaam opnieuw horen" title="Langzaam (Shift + Spatie)" onClick={slow}><Turtle className="size-6" aria-hidden /></TactileButton>
            </div>
          )}
          {exercise.cloze && <Cloze cloze={exercise.cloze} word={word} width={Math.max(...options.map((o) => o.text.length))} />}
          {!exercise.cloze && exercise.promptEs && <p lang="es" className={`font-display leading-snug font-medium text-balance ${size(exercise.promptEs)}`}>{exercise.promptEs}</p>}
          {exercise.promptNl && <p className={exercise.cloze || exercise.promptEs ? 'mt-3 text-lg text-muted' : `font-display leading-snug font-medium text-balance ${size(exercise.promptNl)}`}>{exercise.promptNl}</p>}
          {open && <VoiceNotice ids={[audio.id]} />}
        </div>

        {['choice', 'cloze'].includes(mode) && <OptionGrid options={options} selectedId={answer} correctId={final ? exercise.correctId : null} onSelect={setAnswer} disabled={!!final} />}
        {mode === 'tiles' && <WordBank tiles={tiles} value={answer} onChange={setAnswer} disabled={!!final} />}
        {mode === 'typing' && (
          <div>
            <input ref={input} type="text" lang="es" value={answer} readOnly={!!final} onChange={(e) => setAnswer(e.target.value)} placeholder="Typ in het Spaans" aria-label="Jouw antwoord in het Spaans"
              autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="field min-h-14 w-full scroll-my-24 font-display text-xl" />
            {!final && <AccentBar onInsert={(c) => insertAt(input.current, c, setAnswer)} />}
          </div>
        )}

        <div role="status">
          {retry && !final && (
            <div className="enter mt-4 rounded-2xl bg-warn-soft p-4">
              <p className="flex items-center gap-2 font-bold text-warn"><CircleAlert className="size-5 shrink-0" aria-hidden /> Probeer het nog een keer</p>
              {retry.message && <p className="mt-1">{retry.message}</p>}
              {retry.diff?.length > 0 && <div className="mt-2"><Diff diff={retry.diff} reveal={false} /></div>}
            </div>
          )}
        </div>

        {!final && exercise.hints.length > 0 && (
          <div className="mt-5 flex flex-col items-center gap-2">
            {exercise.hints.map((h, i) => (hints.includes(i)
              ? <p key={h.label} className="enter rounded-2xl bg-sunken px-4 py-3 text-center"><span className="font-semibold">{h.label}: </span>{h.text}</p>
              : <TactileButton key={h.label} className="btn text-brand hover:bg-sunken" onClick={() => openHint(i)}><Lightbulb className="size-5" aria-hidden /> Hint: {h.label}</TactileButton>))}
          </div>
        )}
      </motion.div>

      {final ? <FeedbackDrawer exercise={exercise} result={final.result} outcome={final.outcome} onContinue={next} /> : (
        <ShellFooter>
          <div className="flex gap-3 bg-linear-to-t from-bg from-80% to-transparent px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            {mode === 'tiles' && answer.length > 0
              ? <TactileButton className="btn-plain min-h-14 shrink-0 px-4" onClick={() => setAnswer([])}><RotateCcw className="size-5" aria-hidden /> Wissen</TactileButton>
              : !copy && <TactileButton className="btn-plain min-h-14 shrink-0 px-4" onClick={giveUp}>Weet ik niet</TactileButton>}
            <TactileButton className="btn-primary min-h-14 flex-1 text-lg" disabled={empty} onMouseDown={(e) => e.preventDefault()} onClick={check}>Controleer <Key>Enter</Key></TactileButton>
          </div>
        </ShellFooter>
      )}
    </>
  );
}
