import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { Lightbulb, RotateCw, Volume2 } from 'lucide-react';
import FocusShell, { SessionDone, Stage, ThumbZone } from '../Layout/FocusShell.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { FLIP, SPRING } from '../ui/motion.js';
import { GradeBar, Key, useKeys, VoiceNotice } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress } from '../../hooks/useProgress.js';
import { advanceQueue } from '../../lib/session.js';

const SWIPE = 90; // zo ver moet je vegen voordat het telt
const ELASTIC = 0.65; // de kaart loopt iets achter op je vinger
const textSize = (s) => (s.length > 60 ? 'text-2xl sm:text-3xl' : s.length > 28 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl');

function Face({ card, side, back, flipped, hint, onHint }) {
  const spanish = side === 'es';
  const hidden = flipped !== !!back;
  return (
    <div className={`flip-face relative flex min-h-[min(25rem,52dvh)] flex-col items-center justify-center overflow-hidden rounded-[2rem] p-6 text-center shadow-float sm:p-9 ${back ? 'flip-back' : ''} ${spanish ? 'bg-forest text-cream' : 'border border-line bg-surface'}`}
      aria-hidden={hidden} inert={hidden}>
      <p className={`text-sm font-semibold ${spanish ? 'text-cream/80' : 'text-muted'}`}>{spanish ? 'Spaans' : 'Nederlands'}</p>
      <p lang={spanish ? 'es' : 'nl'} className={`my-auto py-5 leading-snug text-balance ${spanish ? 'font-display font-medium' : 'font-semibold'} ${textSize(card[side])}`}>{card[side]}</p>
      {spanish && (
        <TactileButton className="btn bg-cream/15 hover:bg-cream/25" onClick={(e) => { e.stopPropagation(); player.play(card); }}>
          <Volume2 className="size-5" aria-hidden /> Luister <ItemWaveform id={card.id} bars={5} className="h-5 text-cream" /> <Key>R</Key>
        </TactileButton>
      )}
      {back && <p className={`mt-5 max-w-prose ${spanish ? 'text-cream/90' : 'text-muted'}`}>{card.explanation}</p>}
      {!back && card.hint && (
        <div className="mt-4 flex min-h-12 items-center">
          {hint ? <p className="enter">{card.hint}</p> : (
            <TactileButton className={`btn ${spanish ? 'hover:bg-cream/15' : 'hover:bg-sunken'}`} onClick={(e) => { e.stopPropagation(); onHint(); }}>
              <Lightbulb className="size-5" aria-hidden /> Hint <Key>H</Key>
            </TactileButton>
          )}
        </div>
      )}
      {/* Lichtglans die over de kaart trekt terwijl hij draait. */}
      <motion.span key={String(flipped)} initial={{ opacity: 0 }} animate={{ opacity: flipped || back ? [0, 0.35, 0] : 0 }} transition={{ duration: 0.45 }}
        className="pointer-events-none absolute inset-0 bg-linear-120 from-transparent via-white/60 to-transparent" aria-hidden />
    </div>
  );
}

/** De bovenste kaart: draait in 3D en is te vegen. De uitkomst gaat via `onSwipe(dx)`. */
function TopCard({ card, front, back, flipped, hint, onHint, onFlip, onSwipe }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-9, 9]);
  const good = useTransform(x, [15, SWIPE * ELASTIC], [0, 1]);
  const again = useTransform(x, [-SWIPE * ELASTIC, -15], [1, 0]);
  const dragged = useRef(false);
  return (
    <motion.div drag="x" dragSnapToOrigin dragMomentum={false} dragElastic={ELASTIC} dragConstraints={{ left: 0, right: 0 }} dragTransition={{ bounceStiffness: 380, bounceDamping: 30 }}
      style={{ x, rotate }} className="relative z-10 cursor-pointer select-none [grid-area:1/1]" whileTap={{ scale: 0.99 }}
      variants={{
        behind: { scale: 0.95, y: 16, opacity: 1 },
        top: { scale: 1, y: 0, opacity: 1, transition: SPRING },
        gone: (dir) => ({ x: dir * 460, opacity: 0, transition: { duration: 0.28, ease: 'easeOut' } }),
      }} initial="behind" animate="top" exit="gone"
      onPointerDown={() => { dragged.current = false; }} onDragStart={() => { dragged.current = true; }}
      onDragEnd={(_e, info) => { if (Math.abs(info.offset.x) > SWIPE) onSwipe(info.offset.x); }}
      onClick={() => { if (!dragged.current) onFlip(); }}>
      <div className="flip-scene">
        <motion.div className="flip-card" initial={false} animate={{ rotateY: flipped ? 180 : 0 }} transition={FLIP}>
          <Face card={card} side={front} flipped={flipped} hint={hint} onHint={onHint} />
          <Face card={card} side={back} back flipped={flipped} />
        </motion.div>
      </div>
      {flipped && (
        <>
          <motion.div style={{ opacity: good }} className="pointer-events-none absolute inset-0 rounded-[2rem] shadow-[0_0_0_4px_var(--good),0_0_44px_var(--good)]" aria-hidden><span className="absolute top-5 left-5 rounded-full bg-good-soft px-4 py-2 font-bold text-good">Goed</span></motion.div>
          <motion.div style={{ opacity: again }} className="pointer-events-none absolute inset-0 rounded-[2rem] shadow-[0_0_0_4px_var(--bad),0_0_44px_var(--bad)]" aria-hidden><span className="absolute top-5 right-5 rounded-full bg-bad-soft px-4 py-2 font-bold text-bad">Nog oefenen</span></motion.div>
        </>
      )}
    </motion.div>
  );
}

/**
 * Stapel flipcards met beoordeling. `turn` is het volgnummer van de beurt; `left` hoeveel kaarten er nog liggen
 * (de twee daarachter zie je als rand). `announce` speelt het Spaans meteen af.
 */
export function FlipCard({ card, turn = 0, left = 1, direction, autoplay, announce, onGrade, children }) {
  const [view, setView] = useState({ turn, flipped: false, hint: false });
  const [exitTo, setExitTo] = useState(1);
  const { flipped, hint } = view.turn === turn ? view : { flipped: false, hint: false };
  const graded = useRef(-1);
  const front = direction === 'es-nl' ? 'es' : 'nl';
  const back = front === 'es' ? 'nl' : 'es';
  const spanishVisible = (front === 'es') !== flipped;

  useEffect(() => {
    if (announce && autoplay && front === 'es') player.play(card);
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps -- alleen bij het verschijnen van de kaart

  const flip = () => {
    if (autoplay && !spanishVisible) player.play(card);
    setView({ turn, flipped: !flipped, hint });
  };
  const grade = (g) => {
    if (!flipped || graded.current === turn) return; // nooit twee keer dezelfde beurt
    graded.current = turn;
    setExitTo(g === 'again' ? -1 : 1);
    player.stop();
    onGrade(g);
  };

  useKeys({
    Space: flip,
    1: () => grade('again'), 2: () => grade('hard'), 3: () => grade('good'), 4: () => grade('easy'),
    // In de richting NL → ES zou de audio vóór het omdraaien het antwoord verklappen.
    r: () => spanishVisible && player.play(card),
    h: () => !flipped && setView({ turn, flipped, hint: true }),
  });

  return (
    <>
      <Stage>
        {children}
        <div className="grid pb-7">
          {[2, 1].filter((n) => n < left).map((n) => (
            <div key={n} aria-hidden className="rounded-[2rem] border border-line bg-surface shadow-card [grid-area:1/1]" style={{ transformOrigin: 'bottom', transform: `translateY(${n * 12}px) scale(${1 - n * 0.05})`, opacity: n === 1 ? 0.95 : 0.7 }} />
          ))}
          <AnimatePresence custom={exitTo} initial={false}>
            <TopCard key={`${turn}-${direction}`} card={card} front={front} back={back} flipped={flipped} hint={hint}
              onHint={() => setView({ turn, flipped, hint: true })} onFlip={flip} onSwipe={(dx) => (flipped ? grade(dx > 0 ? 'good' : 'again') : flip())} />
          </AnimatePresence>
        </div>
        <p className="sr-only" aria-live="polite">{flipped ? `Achterkant: ${card[back]}` : ''}</p>
        <VoiceNotice ids={[card.id]} />
        <p className="mt-1 text-center text-sm text-muted pointer-fine:hidden">{flipped ? 'Veeg naar rechts voor Goed, naar links voor Nog oefenen' : 'Tik of veeg om de kaart om te draaien'}</p>
      </Stage>
      <ThumbZone>
        {flipped
          ? <div className="enter"><GradeBar id={card.id} onGrade={grade} /></div>
          : <TactileButton className="btn-primary min-h-16 w-full text-lg" onClick={flip}><RotateCw className="size-5" aria-hidden /> Draai om <Key>Spatie</Key></TactileButton>}
      </ThumbZone>
    </>
  );
}

/** Houdt de wachtrij van een sessie bij: 'opnieuw' komt drie plekken verderop terug. */
export function useSessionQueue(ids) {
  const [queue, setQueue] = useState(ids);
  const [turn, setTurn] = useState(0);
  const [missed, setMissed] = useState(() => new Set());
  const grade = (g) => {
    progress.grade(queue[0], g);
    if (g === 'again') setMissed(new Set(missed).add(queue[0]));
    setQueue(advanceQueue(queue, g));
    setTurn(turn + 1);
  };
  return { current: queue[0], left: queue.length, done: ids.length - queue.length, turn, missed: missed.size, grade };
}

export const QueueDone = ({ count, missed, noun, actions }) => (
  <SessionDone score={count ? (count - missed) / count : 1} actions={actions}>
    <p>Je hebt {count} {noun[count === 1 ? 0 : 1]} afgerond{missed ? `, waarvan ${missed} na extra herhaling.` : ', allemaal in één keer.'}</p>
  </SessionDone>
);

/** Een stapel flipcards in de focusmodus. Geef een nieuwe `key` mee om opnieuw te beginnen. */
export default function CardSession({ label, cards, direction, autoplay, options, actions }) {
  const [ids] = useState(() => cards.map((c) => c.id));
  const session = useSessionQueue(ids);
  const card = cards.find((c) => c.id === session.current);
  return (
    <FocusShell label={label} pos={session.done + 1} done={session.done} total={ids.length} step={session.turn} autoplay options={options}>
      {card
        ? <FlipCard card={card} turn={session.turn} left={session.left} direction={direction} autoplay={autoplay} announce onGrade={session.grade} />
        : <QueueDone count={ids.length} missed={session.missed} noun={['kaart', 'kaarten']} actions={actions} />}
    </FocusShell>
  );
}
