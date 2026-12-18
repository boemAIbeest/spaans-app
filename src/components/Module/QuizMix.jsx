import { useEffect, useState } from 'react';
import { ListChecks, Play, RotateCcw } from 'lucide-react';
import { SessionDone, SetupPanel } from '../Layout/FocusShell.jsx';
import PracticeRun, { dutchOf, spanishOf } from '../Practice/PracticeRun.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Spanish } from '../ui.jsx';
import { progress } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { buildQuiz } from '../../lib/session.js';

/** Gemengde oefeningen uit één module, met dezelfde oefenvormen en uitleg als de dagelijkse sessie. */
export default function QuizMix({ module, session }) {
  const make = () => buildQuiz(module, progress.get().items);
  const [quiz, setQuiz] = useState(() => ({ n: 0, tasks: make() }));
  const restart = () => setQuiz((q) => ({ n: q.n + 1, tasks: make() }));
  useEffect(() => { if (!session) restart(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps -- na het sluiten ligt er meteen een nieuwe quiz klaar

  if (!session || !quiz.tasks.length)
    return (
      <SetupPanel icon={ListChecks} title="Quiz" text="Vertalen, luisteren, typen en zinnen bouwen door elkaar. Wat fout gaat, komt later in de quiz terug."
        action={quiz.tasks.length
          ? <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {quiz.tasks.length} {quiz.tasks.length === 1 ? 'vraag' : 'vragen'}</TactileButton>
          : <p className="rounded-2xl bg-sunken p-4 text-center">Deze module heeft nog geen oefeningen voor een quiz.</p>} />
    );

  return (
    <PracticeRun key={quiz.n} label={`Quiz: ${module.title}`} tasks={quiz.tasks} modules={[module]}>
      {({ total, missed }) => (
        <SessionDone title={missed.length ? '¡Bien hecho!' : '¡Perfecto!'} score={total ? (total - missed.length) / total : 1} actions={<>
          <TactileButton className="btn-primary" onClick={restart}><RotateCcw className="size-5" aria-hidden /> Nieuwe quiz</TactileButton>
          <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
        </>}>
          <p>{total - missed.length} van {total} zonder fouten</p>
          {missed.length > 0 && (
            <div className="panel mt-6 p-5 text-left text-base text-ink">
              <h3 className="font-display text-lg font-semibold">Kijk hier nog eens naar</h3>
              <ul className="mt-2 divide-y divide-line">{missed.map((t) => <li key={t.id} className="grid grid-cols-2 gap-4 py-2.5"><Spanish es={spanishOf(t)} gender={t.raw.gender} className="es text-lg" /><span className="self-center text-muted">{dutchOf(t)}</span></li>)}</ul>
            </div>
          )}
        </SessionDone>
      )}
    </PracticeRun>
  );
}
