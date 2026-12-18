import { useState } from 'react';
import PracticeRun from './PracticeRun.jsx';
import { SessionDone } from '../Layout/FocusShell.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Loading } from '../ui.jsx';
import { loadAllModules, useLoad } from '../../lib/data.js';
import { buildDailySession, buildStruggleSession } from '../../lib/session.js';
import { progress } from '../../hooks/useProgress.js';

const build = (modules, micro) => {
  const { items, opened, settings } = progress.get();
  return micro ? buildStruggleSession(modules, items, Date.now()) : buildDailySession(modules, items, settings, Date.now(), opened);
};

const Home = () => <TactileButton className="btn-primary min-h-14" href="#/beginner">Naar het overzicht</TactileButton>;

function Loaded({ modules, index, micro }) {
  // De sessie ligt vast vanaf de start, zodat oefeningen niet verschuiven terwijl je bezig bent.
  const [round, setRound] = useState(() => ({ n: 0, ...build(modules, micro) }));
  const again = () => setRound({ n: round.n + 1, ...build(modules, micro) });
  const titleOf = (task) => { const m = index.find((x) => x.moduleId === task.moduleId); return m ? `${m.order}. ${m.title}` : ''; };

  if (!round.tasks.length)
    return (
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4">
        {micro
          ? <SessionDone title="¡Muy bien!" actions={<Home />}><p>Je hebt nu geen struikelblokken.</p></SessionDone>
          : (
            <SessionDone title="¡Hasta mañana!" actions={<Home />}>
              <p>Je bent klaar voor vandaag. Morgen staat er weer een sessie voor je klaar.</p>
              <p className="mt-2 text-base">Wil je toch verder? Open een module, of verhoog je daglimiet op het overzicht.</p>
            </SessionDone>
          )}
      </div>
    );
  return (
    <PracticeRun key={round.n} label={micro ? 'Struikelblokken oefenen' : 'Dagelijkse training'} tasks={round.tasks} modules={modules} titleOf={titleOf} closeHref="#/beginner">
      {({ total, missed }) => (
        <SessionDone score={total ? (total - missed.length) / total : 1} actions={<><Home /><TactileButton className="btn-plain min-h-14" onClick={again}>{micro ? 'Oefen nog een keer' : 'Kijk of er nog meer is'}</TactileButton></>}>
          <p>Je hebt {total} {total === 1 ? 'oefening' : 'oefeningen'} afgerond{missed.length ? `, waarvan ${missed.length} na extra herhaling.` : ', allemaal zonder fouten.'}</p>
          {round.dueLeft > 0 && <p className="mt-2 text-base">Er {round.dueLeft === 1 ? 'staat' : 'staan'} nog {round.dueLeft} {round.dueLeft === 1 ? 'herhaling' : 'herhalingen'} klaar.</p>}
        </SessionDone>
      )}
    </PracticeRun>
  );
}

/** Dagelijkse sessie, of met `micro` een korte sessie met alleen je struikelblokken. */
export default function DailySession({ index, micro = false }) {
  const { data } = useLoad(() => loadAllModules(index), 'all');
  return data ? <Loaded index={index} micro={micro} modules={index.filter((m) => m.isUnlocked).map((m) => data[m.moduleId]).filter((m) => !m.error)} /> : <Loading />;
}
