import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import AppNotices from './components/Layout/AppNotices.jsx';
import BottomNav from './components/Layout/BottomNav.jsx';
import Navbar from './components/Layout/Navbar.jsx';
import StatusScreen from './components/Layout/StatusScreen.jsx';
import BeginnerHub, { ModuleList } from './components/Hub/BeginnerHub.jsx';
import ModuleWorkspace from './components/Module/ModuleWorkspace.jsx';
import DailySession from './components/Practice/DailySession.jsx';
import { ErrorMessage, Loading } from './components/ui.jsx';
import { loadIndex, loadVoices, useLoad } from './lib/data.js';
import { PRACTICE, useRoute } from './lib/route.js';
import { player } from './hooks/useAudioPlayer.js';
import { useProgress } from './hooks/useProgress.js';

function useTheme(theme) {
  useEffect(() => {
    const dark = document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171c18' : '#F4F1EA'); // statusbalk loopt door in de achtergrond
  }, [theme]);
}

export default function App() {
  const route = useRoute();
  const { settings } = useProgress();
  const { data: index, error } = useLoad(() => loadIndex(route.level), route.level);
  useTheme(settings.theme);

  // Zonder stemprofielen werkt de app gewoon door, met alleen de standaardopnames.
  useEffect(() => { loadVoices().then(player.setVoices, (e) => console.warn(e.message)); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.session]);
  useEffect(() => () => player.reset(), [route.page, route.tab, route.session]);

  const entry = index?.find((m) => m.slug === route.page);
  const focus = PRACTICE.includes(route.page) || (route.session && !!entry?.isUnlocked);
  // Kop en menu wisselen pas als de vorige pagina weg is; anders verspringt die nog tijdens het vervagen.
  const [frame, setFrame] = useState({ page: route.page, focus });
  const latest = useRef(null);
  useEffect(() => { latest.current = { page: route.page, focus }; });
  useEffect(() => { setFrame((f) => (f.page === route.page ? { ...f, focus } : f)); }, [route.page, focus]);
  const bare = frame.page === route.page ? focus : frame.focus;
  const onExitComplete = () => { window.scrollTo(0, 0); setFrame(latest.current); };

  let content;
  if (route.page === 'voortgang') content = <StatusScreen />;
  else if (error) content = <ErrorMessage>{error}</ErrorMessage>;
  else if (!index) content = <Loading />;
  else if (!route.page) content = <BeginnerHub index={index} />;
  else if (route.page === 'modules') content = <ModuleList index={index} />;
  else if (PRACTICE.includes(route.page)) content = <DailySession key={route.page} index={index} micro={route.page === 'struikelblokken'} />;
  else if (entry?.isUnlocked) content = <ModuleWorkspace entry={entry} tab={route.tab} session={route.session} />;
  else content = <ErrorMessage>{entry ? 'Deze module is nog vergrendeld.' : 'Deze module bestaat niet.'}</ErrorMessage>;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh">
        {!bare && <Navbar level={route.level} page={frame.page} />}
        {/* Alleen doorzichtigheid: een verschuiving zou de vaste knoppen onderaan laten meebewegen. */}
        <AnimatePresence mode="wait" initial={false} onExitComplete={onExitComplete}>
          <motion.main key={route.page ?? 'dashboard'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}
            className={focus ? '' : 'mx-auto max-w-6xl px-4 pt-4 pb-[calc(var(--nav)+2.5rem)] sm:px-6 sm:pt-6'}>
            {content}
          </motion.main>
        </AnimatePresence>
        <AppNotices practising={!!route.page && !['modules', 'voortgang'].includes(route.page)} />
        {!bare && <BottomNav level={route.level} page={route.page} />}
      </div>
    </MotionConfig>
  );
}
