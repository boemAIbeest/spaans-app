import { BookOpen, ChartNoAxesColumn, House, Play } from 'lucide-react';
import { Pill } from '../ui/AnimatedTabs.jsx';

const ITEMS = [
  { page: null, label: 'Dashboard', icon: House },
  { page: 'oefenen', label: 'Training', icon: Play },
  { page: 'modules', label: 'Modules', icon: BookOpen },
  { page: 'voortgang', label: 'Voortgang', icon: ChartNoAxesColumn },
];

/** Zwevende balk onderaan op de telefoon. De ruimte ervoor staat als --nav in index.css. */
export default function BottomNav({ level, page }) {
  const active = page === null || ['oefenen', 'voortgang'].includes(page) ? page : 'modules'; // in een module hoort 'Modules' bij
  return (
    <nav aria-label="Hoofdmenu" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:hidden">
      <ul className="pointer-events-auto mx-auto grid max-w-md grid-cols-4 rounded-full border border-line bg-surface p-1.5 shadow-float">
        {ITEMS.map(({ page: p, label, icon: Icon }) => (
          <li key={label}>
            <a href={`#/${level}${p ? `/${p}` : ''}`} aria-current={active === p ? 'page' : undefined}
              className={`relative flex h-13 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold transition-colors ${active === p ? 'text-brand' : 'text-muted'}`}>
              {active === p && <Pill group="hoofdmenu" className="bg-brand-soft" />}
              <Icon className="relative size-5" aria-hidden />
              <span className="relative">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
