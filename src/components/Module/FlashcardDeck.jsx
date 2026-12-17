import { useMemo, useState } from 'react';
import { Layers, Play, RotateCcw } from 'lucide-react';
import CardSession from './CardSession.jsx';
import { Choice, SetupPanel } from '../Layout/FocusShell.jsx';
import AnimatedTabs from '../ui/AnimatedTabs.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Toggle, VoicePicker } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf, useProgress } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { toCard } from '../../lib/session.js';
import { shuffle } from '../../lib/text.js';

const SELECTIONS = [['all', 'Alle kaarten'], ['todo', 'Alleen nog niet beheerst'], ['struggle', 'Alleen struikelblokken']];
const DIRECTIONS = [{ id: 'es-nl', label: 'Spaans → Nederlands' }, { id: 'nl-es', label: 'Nederlands → Spaans' }];

function Direction() {
  const { settings, set } = useProgress();
  return <AnimatedTabs label="Richting" options={DIRECTIONS} value={settings.direction} onChange={(direction) => { player.stop(); set({ direction }); }} className="sm:col-span-2" />;
}

export default function FlashcardDeck({ module, session }) {
  const { settings, set } = useProgress();
  const [selection, setSelection] = useState('all');
  const [mixed, setMixed] = useState(false);
  const [round, setRound] = useState(0);

  // De selectie wordt bij de start vastgelegd, zodat kaarten niet verdwijnen terwijl je oefent.
  const cards = useMemo(() => {
    const { items } = progress.get();
    const list = module.flashcards
      .filter((c) => selection === 'all' || (selection === 'todo' ? statusOf(items, c.id) !== 'mastered' : statusOf(items, c.id) === 'struggle'))
      .map((c) => toCard(c, 'flashcards'));
    return mixed ? shuffle(list) : list;
  }, [module, selection, mixed, round, session]); // eslint-disable-line react-hooks/exhaustive-deps -- een nieuwe ronde of sessie kiest opnieuw

  if (session && cards.length)
    return (
      <CardSession key={round} label={`Flipcards: ${module.title}`} cards={cards} direction={settings.direction} autoplay={settings.autoplay} options={<Direction />}
        actions={<>
          <TactileButton className="btn-primary" onClick={() => { setMixed(true); setRound(round + 1); }}><RotateCcw className="size-5" aria-hidden /> Nog een ronde</TactileButton>
          <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
        </>} />
    );

  return (
    <SetupPanel icon={Layers} title="Flipcards" text="Draai een kaart om en kijk of je het wist. Wat je nog wilt oefenen, komt een paar kaarten later terug."
      action={cards.length
        ? <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {cards.length} {cards.length === 1 ? 'kaart' : 'kaarten'}</TactileButton>
        : <div className="rounded-2xl bg-sunken p-4 text-center">
            <p>{selection === 'struggle' ? 'Je hebt geen struikelblokken in deze stapel.' : 'Je beheerst alle kaarten van deze module.'}</p>
            <TactileButton className="btn-plain mt-3" onClick={() => { setSelection('all'); closeSession(); }}>Alle kaarten oefenen</TactileButton>
          </div>}>
      <Direction />
      <Choice label="Welke kaarten" value={selection} onChange={setSelection} options={SELECTIONS} />
      <div><span className="text-sm font-semibold text-muted">Stem</span><VoicePicker className="mt-1 block" /></div>
      <div className="grid sm:grid-cols-2">
        <Toggle checked={mixed} onChange={setMixed}>Schudden</Toggle>
        <Toggle checked={settings.autoplay} onChange={(autoplay) => set({ autoplay })}>Audio automatisch</Toggle>
      </div>
    </SetupPanel>
  );
}
