import { Flame, GraduationCap, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Pill } from '../ui/AnimatedTabs.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { LEVELS } from '../../lib/data.js';
import { globalStats, useProgress } from '../../hooks/useProgress.js';

function LevelPicker({ level, className }) {
  return (
    <nav aria-label="Niveau" className={className}>
      <ul className="grid auto-cols-fr grid-flow-col rounded-full bg-sunken p-1">
        {LEVELS.map((l) => (
          <li key={l.id} className="relative">
            {l.available ? (
              <a href={`#/${l.id}`} aria-current={l.id === level ? 'true' : undefined} className={`relative flex min-h-12 items-center justify-center rounded-full px-4 text-sm font-semibold ${l.id === level ? 'text-brand' : 'text-muted'}`}>
                {l.id === level && <Pill group="niveau" />}<span className="relative">{l.label}</span>
              </a>
            ) : (
              <button type="button" disabled title="Binnenkort beschikbaar" className="flex min-h-12 w-full flex-col items-center justify-center rounded-full px-3 text-sm leading-tight text-muted">
                <span className="flex items-center gap-1.5 font-semibold"><Lock className="size-3.5" aria-hidden /> {l.label}</span>
                <span className="text-xs whitespace-nowrap">Binnenkort</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Navbar({ level, page }) {
  const { state, set, settings, saveFailed } = useProgress();
  const stats = globalStats(state);
  const dark = settings.theme === 'dark';
  const overview = page === null || page === 'modules';

  return (
    <header className="pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-3 px-4 pt-3 sm:gap-x-5 sm:px-6 sm:pt-5">
        <a href="#/beginner" className="flex min-h-12 items-center gap-2.5 rounded-full pr-2 font-display text-xl font-semibold">
          <img src="./favicon.svg" alt="" className="size-10 rounded-xl" />
          <span className="max-[359px]:sr-only">Spaans leren</span>
        </a>
        <LevelPicker level={level} className={`order-last w-full md:order-none md:block md:w-96 ${overview ? '' : 'hidden'}`} />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <span className="flex min-h-9 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-brand tabular-nums" title="Geleerde onderdelen">
            <GraduationCap className="size-5" aria-hidden /> {stats.learned}<span className="sr-only"> onderdelen geleerd</span>
          </span>
          <span className="flex min-h-9 items-center gap-1 rounded-full bg-accent-soft px-2.5 text-sm font-bold text-accent tabular-nums" title="Dagen op rij geoefend">
            <Flame className="size-4.5" aria-hidden /> {stats.streak}<span className="sr-only"> dagen op rij geoefend</span>
          </span>
          <TactileButton className="btn btn-icon rounded-full hover:bg-sunken" aria-label={dark ? 'Licht thema' : 'Donker thema'} onClick={() => set({ theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
          </TactileButton>
          <TactileButton href={`#/${level}/voortgang`} className="btn-plain max-md:hidden"><ShieldCheck className="size-5" aria-hidden /> Opslag &amp; status</TactileButton>
        </div>
      </div>
      {saveFailed() && (
        <p role="alert" className="mt-3 bg-warn-soft px-4 py-2 text-center text-warn">Je voortgang kan niet worden opgeslagen in deze browser. Maak een back-up voordat je afsluit.</p>
      )}
    </header>
  );
}
