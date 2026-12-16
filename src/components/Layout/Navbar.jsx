import { Flame, GraduationCap, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { LEVELS } from '../../lib/data.js';
import { globalStats, useProgress } from '../../hooks/useProgress.js';

export default function Navbar({ level, practising }) {
  const { state, set, saveFailed } = useProgress();
  const stats = globalStats(state);
  const dark = document.documentElement.classList.contains('dark');

  return (
    <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 sm:gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <a href="#/beginner" className="flex min-h-12 items-center gap-2 font-display font-bold sm:text-lg">
          <span className="grid size-9 place-items-center rounded-lg bg-forest text-xl leading-none text-white" aria-hidden>ñ</span>
          Spaans leren
        </a>

        <nav aria-label="Niveau" className={`order-last w-full md:order-none md:block md:w-auto ${practising ? 'hidden' : ''}`}>
          <ul className="flex gap-1 rounded-xl bg-sunken p-1">
            {LEVELS.map((l) => (
              <li key={l.id} className="flex-1">
                {l.available ? (
                  <a href={`#/${l.id}`} aria-current={l.id === level ? 'true' : undefined} className="flex min-h-12 items-center justify-center rounded-lg bg-surface px-4 font-semibold shadow-sm">{l.label}</a>
                ) : (
                  <button type="button" disabled title="Binnenkort beschikbaar" className="flex min-h-12 w-full flex-col items-center justify-center px-3 leading-tight text-muted">
                    <span className="flex items-center gap-1.5 font-semibold"><Lock className="size-3.5" aria-hidden /> {l.label}</span>
                    <span className="text-xs whitespace-nowrap"><span className="max-sm:sr-only">Binnenkort beschikbaar</span><span className="sm:hidden" aria-hidden>Binnenkort</span></span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center sm:gap-2">
          <span className="flex items-center gap-1.5 px-1 font-semibold tabular-nums" title="Geleerde items">
            <GraduationCap className="size-5 text-brand" aria-hidden /> {stats.learned}<span className="sr-only"> items geleerd</span>
          </span>
          <span className="flex items-center gap-1.5 px-1 font-semibold tabular-nums" title="Dagen op rij geoefend">
            <Flame className="size-5 text-warn" aria-hidden /> {stats.streak}<span className="sr-only"> dagen op rij geoefend</span>
          </span>
          <button type="button" className="btn btn-icon hover:bg-sunken" aria-label={dark ? 'Licht thema' : 'Donker thema'} onClick={() => set({ theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
          </button>
          <a href={`#/${level}/voortgang`} className="btn-plain max-sm:w-12 max-sm:px-0">
            <ShieldCheck className="size-5" aria-hidden /> <span className="max-sm:sr-only">Opslag &amp; status</span>
          </a>
        </div>
      </div>
      {saveFailed() && (
        <p role="alert" className="bg-warn-soft px-4 py-2 text-center text-warn">Je voortgang kan niet worden opgeslagen in deze browser. Maak een back-up voordat je afsluit.</p>
      )}
    </header>
  );
}
