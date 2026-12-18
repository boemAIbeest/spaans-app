import { useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { activityDays } from '../../lib/stats.js';
import { globalStats, useProgress } from '../../hooks/useProgress.js';

const WEEKS = 5;
// Van zand naar terracotta: hoe voller, hoe meer geoefend.
const LEVELS = ['bg-sunken', 'bg-mark/25', 'bg-mark/50', 'bg-mark/75', 'bg-mark'];
const levelOf = (n) => (n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4);
const WEEKDAYS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const label = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
const count = (n) => `${n} ${n === 1 ? 'oefening' : 'oefeningen'}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const describe = (d) => `${label.format(d.date)}: ${d.n ? count(d.n) : 'niet geoefend'}`;

/**
 * Reeks en activiteit van de laatste vijf weken, per week een rij (maandag eerst). Vandaag is omlijnd.
 * Eén tabstop; pijltjes verplaatsen. Muis, focus en tik tonen dezelfde uitleg, die ook als tekst onder het raster staat.
 */
export default function Heatmap({ className = '' }) {
  const { state } = useProgress();
  const now = Date.now();
  const { streak } = globalStats(state, now);
  const weekday = (new Date(now).getDay() + 6) % 7; // maandag = 0
  const days = activityDays(state.activity, now, (WEEKS - 1) * 7 + weekday + 1);
  const last = days.length - 1;
  const [active, setActive] = useState(last);
  const [tip, setTip] = useState(false);
  const cells = useRef([]);
  const shown = days[Math.min(active, last)];
  const practised = days.filter((d) => d.n > 0).length;

  const move = (i) => { const next = Math.max(0, Math.min(last, i)); setActive(next); setTip(true); cells.current[next]?.focus(); };
  const onKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, Home: -active, End: last - active }[e.key];
    if (step !== undefined) { e.preventDefault(); move(active + step); }
    if (e.key === 'Escape') setTip(false);
  };

  return (
    <section className={`panel p-5 sm:p-6 ${className}`} aria-labelledby="heatmap-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="heatmap-title" className="text-xl font-semibold">Laatste {WEEKS} weken</h2>
        <p className="flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-semibold text-brand">
          <Flame className="size-4.5" aria-hidden /> <span className="font-mono">{streak}</span> {streak === 1 ? 'dag' : 'dagen'} op rij
        </p>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs text-muted" aria-hidden>
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div role="group" aria-label="Activiteit per dag. Gebruik de pijltjes om een dag te kiezen." className="relative mt-1.5 grid grid-cols-7 gap-1.5"
        onKeyDown={onKey} onMouseLeave={() => setTip(false)}>
        {days.map((d, i) => (
          <button key={d.key} type="button" ref={(el) => { cells.current[i] = el; }} tabIndex={i === active ? 0 : -1}
            aria-label={describe(d)} aria-current={i === last ? 'date' : undefined} aria-describedby={i === active && tip ? 'heatmap-tip' : undefined}
            onMouseEnter={() => { setActive(i); setTip(true); }} onFocus={() => { setActive(i); setTip(true); }} onBlur={() => setTip(false)}
            onClick={() => { setActive(i); setTip(true); }}
            className={`aspect-square min-h-6 rounded-lg ${LEVELS[levelOf(d.n)]} ${i === last ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''} ${i === active && tip ? 'outline-2 outline-offset-2 outline-ink' : ''}`} />
        ))}
        {tip && (
          <p id="heatmap-tip" role="tooltip"
            className="pointer-events-none absolute z-10 w-max max-w-56 -translate-x-1/2 -translate-y-full rounded-xl bg-ink px-3 py-1.5 text-sm text-bg shadow-float"
            style={{ left: `clamp(5.5rem, ${((Math.min(active, last) % 7) + 0.5) * (100 / 7)}%, calc(100% - 5.5rem))`, top: `calc(${Math.floor(Math.min(active, last) / 7) * (100 / WEEKS)}% - 0.5rem)` }}>
            {describe(shown)}
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted">
        <p className="font-semibold text-ink">{cap(describe(shown))}</p>
        <p>{practised} {practised === 1 ? 'dag' : 'dagen'} geoefend</p>
        <p className="flex items-center gap-1" aria-hidden>minder {LEVELS.map((c) => <span key={c} className={`size-3 rounded-sm ${c}`} />)} meer</p>
      </div>
    </section>
  );
}
