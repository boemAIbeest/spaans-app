import { useId } from 'react';
import { motion } from 'framer-motion';
import { SPRING } from './motion.js';

/** De zwevende achtergrond die meeschuift naar de gekozen optie. `group` is per balk uniek. */
export const Pill = ({ group, className = 'bg-surface shadow-sm' }) => (
  <motion.span layoutId={group} transition={SPRING} className={`absolute inset-0 rounded-full ${className}`} aria-hidden />
);

/**
 * Rij keuzes met een meeschuivende pil. options: [{ id, label, short, icon }].
 * tabs = echte tabbladen (pijltjestoetsen werken), anders een groep knoppen.
 */
export default function AnimatedTabs({ label, options, value, onChange, tabs = false, stacked = false, className = '' }) {
  const group = useId();
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!tabs || !step) return;
    e.preventDefault();
    const next = options[(options.findIndex((o) => o.id === value) + step + options.length) % options.length];
    onChange(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  return (
    <div role={tabs ? 'tablist' : 'group'} aria-label={label} onKeyDown={onKeyDown}
      className={`grid auto-cols-fr grid-flow-col gap-0.5 bg-sunken p-1 ${stacked ? 'rounded-[2rem]' : 'rounded-full'} ${className}`}>
      {options.map(({ id, label: text, short, icon: Icon }) => {
        const active = id === value;
        const state = tabs
          ? { id: `tab-${id}`, role: 'tab', 'aria-selected': active, 'aria-controls': 'tabpanel', tabIndex: active ? 0 : -1 }
          : { 'aria-pressed': active };
        return (
          <button key={id} type="button" {...state} aria-label={short ? text : undefined} title={short ? text : undefined} onClick={() => onChange(id)}
            className={`relative flex min-h-12 items-center justify-center rounded-full text-center leading-tight font-semibold transition-colors ${stacked ? 'min-h-14 flex-col gap-1 px-1 text-xs md:min-h-12 md:flex-row md:gap-2 md:text-sm' : 'gap-2 px-2 text-sm sm:px-4'} ${active ? 'text-brand' : 'text-muted hover:text-ink'}`}>
            {active && <Pill group={group} />}
            {Icon && <Icon className="relative size-5 shrink-0" aria-hidden />}
            <span className="relative">{short ?? text}</span>
          </button>
        );
      })}
    </div>
  );
}
