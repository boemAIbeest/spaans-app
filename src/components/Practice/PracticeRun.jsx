import { useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import ExercisePlayer from './ExercisePlayer.jsx';
import FocusShell from '../Layout/FocusShell.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress } from '../../hooks/useProgress.js';
import { buildExercise } from '../../lib/exercises.js';
import { advanceRun, lineAudio, startRun, toAudio } from '../../lib/session.js';

export const spanishOf = (task) => task.raw.frontEs ?? task.raw.es;
export const dutchOf = (task) => task.raw.backNl ?? task.raw.nl;
const audioOf = (task) => (task.source === 'line' ? lineAudio(task.raw) : toAudio(task.raw, spanishOf(task)));

/** Bouwt de oefening voor deze beurt. Is er geen Spaanse stem te horen, dan wordt het een tekstoefening. */
function useExercise(task, turn, modules) {
  const [built, setBuilt] = useState({ turn: -1, exercise: null, fresh: false });
  useEffect(() => {
    let active = true;
    if (!task) return undefined;
    player.canPlay(audioOf(task)).then((hasVoice) => {
      if (!active) return;
      const record = progress.get().items[task.id];
      setBuilt({ turn, fresh: !record, exercise: buildExercise(task, { record, pool: modules, hasVoice }) });
    });
    return () => { active = false; };
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps -- één oefening per beurt, ook als de voortgang intussen wijzigt
  return built.turn === turn ? built : {};
}

/**
 * Doorloopt een reeks oefeningen in de focusmodus. Wat misgaat, komt een paar beurten later terug.
 * `children` krijgt aan het eind { total, missed } (missed: de taken die niet in één keer goed gingen).
 */
export default function PracticeRun({ label, tasks, modules, titleOf, closeHref, children }) {
  const [run, setRun] = useState(() => startRun(tasks));
  const [turn, setTurn] = useState(0);
  const [missed, setMissed] = useState([]);
  const last = useRef(null);
  const task = run.queue[0];
  const { exercise, fresh } = useExercise(task, turn, modules);

  const onResult = (attempt) => {
    const outcome = progress.attempt(task.id, attempt);
    last.current = { outcome: outcome.outcome, hintsUsed: attempt.hintsUsed };
    if (outcome.outcome === 'wrong') setMissed((list) => (list.some((t) => t.id === task.id) ? list : [...list, task]));
    return outcome;
  };
  const onContinue = () => {
    setRun(advanceRun(run, last.current));
    last.current = null;
    setTurn(turn + 1);
  };

  return (
    <FocusShell label={label} pos={run.done + 1} done={run.done} total={run.total} step={turn} closeHref={closeHref} autoplay>
      {!task ? children({ total: run.total, missed }) : exercise && (
        <ExercisePlayer key={turn} exercise={exercise} run={run} onResult={onResult} onContinue={onContinue}>
          <p className="mb-3 flex flex-wrap items-center justify-center gap-2 text-center">
            {exercise.isStruggle && <span className="chip bg-bad-soft text-bad"><TriangleAlert className="size-4" aria-hidden /> Struikelblok</span>}
            {task.redemption ? <span className="chip bg-warn-soft text-warn">Nog een keer</span> : fresh && <span className="chip bg-accent-soft text-accent">Nieuw</span>}
            {titleOf && <span className="text-sm text-muted">{titleOf(task)}</span>}
          </p>
        </ExercisePlayer>
      )}
    </FocusShell>
  );
}
