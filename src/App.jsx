import { useEffect, useSyncExternalStore } from 'react';
import AppNotices from './components/Layout/AppNotices.jsx';
import BottomNav from './components/Layout/BottomNav.jsx';
import Navbar from './components/Layout/Navbar.jsx';
import StatusScreen from './components/Layout/StatusScreen.jsx';
import BeginnerHub, { ModuleList } from './components/Hub/BeginnerHub.jsx';
import ModuleWorkspace from './components/Module/ModuleWorkspace.jsx';
import DailySession from './components/Practice/DailySession.jsx';
import { ErrorMessage, Loading } from './components/ui.jsx';
import { loadIndex, loadVoices, useLoad } from './lib/data.js';
import { player } from './hooks/useAudioPlayer.js';
import { useProgress } from './hooks/useProgress.js';

const subscribe = (cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };

// Adressen: #/beginner, #/beginner/oefenen, #/beginner/modules, #/beginner/voortgang en #/beginner/<module>/<tab>
function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const [, , page, tab] = hash.split('/');
  return { level: 'beginner', page: page || null, tab: tab || 'woorden' };
}

function useTheme(theme) {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = document.documentElement.classList.toggle('dark', theme === 'dark' || (theme !== 'light' && media.matches));
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#18231d' : '#ffffff'); // statusbalk kleurt mee met de kop
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

export default function App() {
  const route = useRoute();
  const { settings } = useProgress();
  const { data: index, error } = useLoad(() => loadIndex(route.level), route.level);
  useTheme(settings.theme);

  // Zonder stemprofielen werkt de app gewoon door, met alleen de standaardopnames.
  useEffect(() => { loadVoices().then(player.setVoices, (e) => console.warn(e.message)); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.page]);
  useEffect(() => () => player.reset(), [route.page, route.tab]);

  const entry = index?.find((m) => m.slug === route.page);
  let content;
  if (route.page === 'voortgang') content = <StatusScreen />;
  else if (error) content = <ErrorMessage>{error}</ErrorMessage>;
  else if (!index) content = <Loading />;
  else if (!route.page) content = <BeginnerHub index={index} />;
  else if (route.page === 'modules') content = <ModuleList index={index} />;
  else if (route.page === 'oefenen') content = <DailySession index={index} />;
  else if (entry?.isUnlocked) content = <ModuleWorkspace key={entry.moduleId} entry={entry} tab={route.tab} />;
  else content = <ErrorMessage>{entry ? 'Deze module is nog vergrendeld.' : 'Deze module bestaat niet.'}</ErrorMessage>;

  const practising = !!route.page && !['modules', 'voortgang'].includes(route.page);
  return (
    <div className="min-h-dvh">
      <Navbar level={route.level} practising={practising} />
      <main className="mx-auto max-w-6xl px-4 pt-3 pb-[calc(var(--nav)+6rem)] sm:px-6 sm:pt-6">{content}</main>
      <AppNotices practising={practising} />
      <BottomNav level={route.level} page={route.page} />
    </div>
  );
}
