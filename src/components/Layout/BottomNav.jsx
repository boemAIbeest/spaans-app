import { BookOpen, ChartNoAxesColumn, House, Play } from 'lucide-react';

const ITEMS = [
  { page: null, label: 'Dashboard', icon: House },
  { page: 'oefenen', label: 'Training', icon: Play },
  { page: 'modules', label: 'Modules', icon: BookOpen },
  { page: 'voortgang', label: 'Voortgang', icon: ChartNoAxesColumn },
];

/** Vaste balk onderaan op de telefoon. De hoogte staat als --nav in index.css. */
export default function BottomNav({ level, page }) {
  const active = page === null || ['oefenen', 'voortgang'].includes(page) ? page : 'modules'; // in een module hoort 'Modules' bij
  return (
    <nav aria-label="Hoofdmenu" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid h-16 grid-cols-4">
        {ITEMS.map(({ page: p, label, icon: Icon }) => (
          <li key={label}>
            <a href={`#/${level}${p ? `/${p}` : ''}`} aria-current={active === p ? 'page' : undefined}
              className={`flex h-full flex-col items-center justify-center gap-1 text-xs font-semibold ${active === p ? 'text-brand' : 'text-muted'}`}>
              <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors ${active === p ? 'bg-brand-soft' : ''}`}><Icon className="size-5" aria-hidden /></span>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
