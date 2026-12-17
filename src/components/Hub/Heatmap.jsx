import { Flame } from 'lucide-react';
import { dayKey } from '../../lib/srs.js';
import { globalStats, useProgress } from '../../hooks/useProgress.js';

const DAYS = 30;
// Van zand via salie naar bosgroen: hoe voller, hoe meer geoefend.
const LEVELS = ['bg-sunken', 'bg-brand/25', 'bg-brand/50', 'bg-brand/75', 'bg-brand'];
const levelOf = (n) => (n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4);
const label = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

/** Streak en activiteit van de laatste 30 dagen. Vandaag staat rechtsonder. */
export default function Heatmap({ className = '' }) {
  const { state } = useProgress();
  const { streak } = globalStats(state);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (DAYS - 1 - i));
    return { key: dayKey(d), text: label.format(d), n: state.activity[dayKey(d)] ?? 0 };
  });
  const active = days.filter((d) => d.n > 0).length;
  const today = days.at(-1).n;
  return (
    <section className={`panel p-5 sm:p-6 ${className}`} aria-labelledby="heatmap-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="heatmap-title" className="text-xl font-semibold">Laatste 30 dagen</h2>
        <p className="flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-bold text-accent"><Flame className="size-4.5" aria-hidden /> {streak} {streak === 1 ? 'dag' : 'dagen'} op rij</p>
      </div>
      <div className="mt-4 grid grid-cols-10 gap-1.5" role="img" aria-label={`Je oefende op ${active} van de laatste 30 dagen.`}>
        {days.map((d, i) => (
          <span key={d.key} title={`${d.text}: ${d.n} ${d.n === 1 ? 'oefening' : 'oefeningen'}`}
            className={`aspect-square rounded-lg ${LEVELS[levelOf(d.n)]} ${i === DAYS - 1 ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`} />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <p>{today ? `Vandaag ${today} ${today === 1 ? 'oefening' : 'oefeningen'}` : 'Vandaag nog niet geoefend'}, {active} actieve {active === 1 ? 'dag' : 'dagen'}</p>
        <p className="flex items-center gap-1" aria-hidden>minder {LEVELS.map((c) => <span key={c} className={`size-3 rounded-sm ${c}`} />)} meer</p>
      </div>
    </section>
  );
}
