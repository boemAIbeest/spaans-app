import { useMemo, useState } from 'react';
import { RotateCcw, Shuffle } from 'lucide-react';
import CardSession from './CardSession.jsx';
import { Toggle, VoicePicker } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf, useProgress } from '../../hooks/useProgress.js';
import { toCard } from '../../lib/session.js';
import { shuffle } from '../../lib/text.js';

const SELECTIONS = { all: 'Alle kaarten', todo: 'Alleen nog niet geleerd', difficult: 'Alleen gemarkeerd als moeilijk' };

function CardSettings({ children }) {
  const { settings, set } = useProgress();
  return (
    <div className="mb-4 grid grid-cols-2 items-center gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-5">
      <label><span className="sr-only">Richting</span>
        <select className="field w-full" value={settings.direction} onChange={(e) => { player.stop(); set({ direction: e.target.value }); }}>
          <option value="es-nl">Spaans → Nederlands</option>
          <option value="nl-es">Nederlands → Spaans</option>
        </select>
      </label>
      {children}
      <Toggle checked={settings.autoplay} onChange={(autoplay) => set({ autoplay })}>Audio automatisch</Toggle>
      <VoicePicker className="col-span-2 max-w-full sm:w-64" />
    </div>
  );
}

export default function FlashcardDeck({ module }) {
  const { settings } = useProgress();
  const [session, setSession] = useState({ selection: 'all', mixed: false, round: 0 });

  // De selectie wordt bij de start vastgelegd, zodat kaarten niet verdwijnen terwijl je oefent.
  const cards = useMemo(() => {
    const { items } = progress.get();
    const list = module.flashcards
      .filter((c) => session.selection === 'all' || (session.selection === 'todo' ? statusOf(items, c.id) !== 'learned' : statusOf(items, c.id) === 'difficult'))
      .map((c) => toCard(c, 'flashcards'));
    return session.mixed ? shuffle(list) : list;
  }, [module, session]);

  const restart = (patch) => { player.stop(); setSession((s) => ({ ...s, ...patch, round: s.round + 1 })); };

  return (
    <>
      <CardSettings>
        <label><span className="sr-only">Selectie</span>
          <select className="field w-full" value={session.selection} onChange={(e) => restart({ selection: e.target.value })}>
            {Object.entries(SELECTIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="btn-plain" onClick={() => restart({ mixed: true })}><Shuffle className="size-5" aria-hidden /> Schudden</button>
      </CardSettings>
      {cards.length ? (
        <CardSession key={session.round} cards={cards} direction={settings.direction} autoplay={settings.autoplay}
          finished={<>
            <button type="button" className="btn-primary" onClick={() => restart({ mixed: true })}><RotateCcw className="size-5" aria-hidden /> Nog een ronde</button>
            <a className="btn-plain" href="#/beginner">Naar het overzicht</a>
          </>} />
      ) : (
        <div className="panel mx-auto max-w-2xl p-10 text-center">
          <p className="text-lg">{session.selection === 'difficult' ? 'Je hebt geen kaarten als moeilijk gemarkeerd.' : 'Je kent alle kaarten van deze module.'}</p>
          <button type="button" className="btn-plain mt-4" onClick={() => restart({ selection: 'all' })}>Alle kaarten oefenen</button>
        </div>
      )}
    </>
  );
}
