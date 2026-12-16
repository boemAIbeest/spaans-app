import { useEffect, useRef, useState } from 'react';
import { Lightbulb, RotateCw, Volume2 } from 'lucide-react';
import { GradeBar, Key, RatePicker, useKeys, VoiceNotice } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress } from '../../hooks/useProgress.js';
import { advanceQueue } from '../../lib/session.js';

const textSize = (s) => (s.length > 60 ? 'text-2xl sm:text-3xl' : s.length > 28 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl');

function Face({ card, side, back, hidden, hint, onHint }) {
  const spanish = side === 'es';
  return (
    <div className={`flip-face flex min-h-72 flex-col items-center justify-center rounded-3xl p-6 text-center sm:min-h-80 sm:p-8 ${back ? 'flip-back' : ''} ${spanish ? 'bg-forest text-white' : 'border border-line bg-surface'}`}
      aria-hidden={hidden} inert={hidden}>
      <p className={`text-sm font-medium ${spanish ? 'text-white/75' : 'text-muted'}`}>{spanish ? 'Spaans' : 'Nederlands'}</p>
      <p lang={spanish ? 'es' : 'nl'} className={`my-auto py-4 font-display leading-tight font-bold text-balance ${textSize(card[side])}`}>{card[side]}</p>
      {spanish && (
        <button type="button" className="btn bg-white/15 hover:bg-white/25" onClick={(e) => { e.stopPropagation(); player.play(card); }}>
          <Volume2 className="size-5" aria-hidden /> Luister <Key>R</Key>
        </button>
      )}
      {back && <p className={`mt-5 max-w-prose ${spanish ? 'text-white/90' : 'text-muted'}`}>{card.explanation}</p>}
      {!back && card.hint && (
        <div className="mt-4 flex min-h-12 items-center">
          {hint ? <p className="enter">{card.hint}</p> : (
            <button type="button" className={`btn ${spanish ? 'hover:bg-white/15' : 'hover:bg-sunken'}`} onClick={(e) => { e.stopPropagation(); onHint(); }}>
              <Lightbulb className="size-5" aria-hidden /> Hint <Key>H</Key>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const SWIPE = 70; // zo ver moet je vegen voordat het telt

/** Eén flipcard met beoordeling. Geef per kaart een nieuwe `key` mee; `announce` speelt het Spaans meteen af. */
export function FlipCard({ card, direction, autoplay, announce, onGrade }) {
  const [flipped, setFlipped] = useState(false);
  const [hint, setHint] = useState(false);
  const [drag, setDrag] = useState(0);
  const swipe = useRef(null);
  const root = useRef(null);
  const front = direction === 'es-nl' ? 'es' : 'nl';
  const back = front === 'es' ? 'nl' : 'es';
  const spanishVisible = (front === 'es') !== flipped;

  useEffect(() => {
    if (announce && autoplay && front === 'es') player.play(card);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- alleen bij het verschijnen van de kaart

  const flip = () => {
    if (autoplay && !spanishVisible) player.play(card);
    setFlipped(!flipped);
    // Op een klein scherm: zorg dat de kaart én de knoppen samen in beeld staan.
    if (root.current.getBoundingClientRect().bottom > window.innerHeight) root.current.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const grade = (g) => { if (flipped) { player.stop(); onGrade(g); } };

  // Vegen met je vinger: voorkant = omdraaien, achterkant = rechts 'Goed' en links 'Opnieuw'.
  const onPointerDown = (e) => { swipe.current = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, moved: false }; };
  const onPointerMove = (e) => {
    const s = swipe.current;
    if (!s || !e.isPrimary) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 8) s.moved = true;
    if (s.moved) setDrag(dx);
  };
  const onPointerUp = (e) => {
    const s = swipe.current;
    if (!s?.moved) return;
    const dx = e.clientX - s.x;
    setDrag(0);
    if (Math.abs(dx) < SWIPE) return;
    if (flipped) grade(dx > 0 ? 'good' : 'again');
    else flip();
  };
  const onPointerCancel = () => { swipe.current = null; setDrag(0); };
  const onClick = () => {
    if (swipe.current?.moved) { swipe.current = null; return; } // het loslaten na vegen is geen tik
    flip();
  };
  const hintSwipe = flipped && Math.abs(drag) > SWIPE ? (drag > 0 ? 'Goed' : 'Opnieuw') : null;

  useKeys({
    Space: flip,
    1: () => grade('again'), 2: () => grade('hard'), 3: () => grade('good'), 4: () => grade('easy'),
    // In de richting NL → ES zou de audio vóór het omdraaien het antwoord verklappen.
    r: () => spanishVisible && player.play(card),
    h: () => !flipped && setHint(true),
  });

  return (
    <div ref={root} className="scroll-mt-3">
      <div key={direction} className="flip-scene enter relative cursor-pointer touch-pan-y select-none" onClick={onClick}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        style={drag ? { translate: `${drag * 0.6}px 0`, rotate: `${drag * 0.02}deg` } : undefined}>
        {hintSwipe && <span className={`absolute top-4 z-10 rounded-xl px-4 py-2 text-lg font-bold ${drag > 0 ? 'left-4 bg-brand text-on-brand' : 'right-4 bg-la-soft text-la'}`} aria-hidden>{hintSwipe}</span>}
        <div className="flip-card" data-flipped={flipped}>
          <Face card={card} side={front} hidden={flipped} hint={hint} onHint={() => setHint(true)} />
          <Face card={card} side={back} back hidden={!flipped} />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{flipped ? `Achterkant: ${card[back]}` : ''}</p>
      <div className="mt-2"><VoiceNotice ids={[card.id]} /></div>
      <div className="mt-2 min-h-18 max-md:sticky max-md:bottom-[calc(var(--nav)+0.75rem)] max-md:z-10">
        {flipped
          ? <div className="enter"><GradeBar id={card.id} onGrade={grade} /></div>
          : <button type="button" className="btn-primary min-h-18 w-full text-lg" onClick={flip}><RotateCw className="size-5" aria-hidden /> Draai om <Key>Spatie</Key></button>}
      </div>
      <p className="mt-3 text-center text-sm text-muted pointer-fine:hidden">{flipped ? 'Veeg naar rechts voor Goed, naar links voor Opnieuw' : 'Tik of veeg om de kaart om te draaien'}</p>
      <div className="mt-4 flex justify-center"><RatePicker /></div>
    </div>
  );
}

export function SessionBar({ done, total }) {
  return (
    <div className="mb-4 flex items-center gap-4">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Voortgang van deze sessie" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="text-sm text-muted tabular-nums">Nog {total - done}</span>
    </div>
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

export function SessionDone({ count, missed, noun, children }) {
  return (
    <div className="panel enter mx-auto max-w-2xl p-8 text-center sm:p-12">
      <h2 className="text-3xl font-bold">¡Muy bien!</h2>
      <p className="mx-auto mt-3 max-w-prose text-lg text-muted">
        Je hebt {count} {noun[count === 1 ? 0 : 1]} afgerond{missed ? `, waarvan ${missed} na extra herhaling.` : ', allemaal in één keer.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

/** Een stapel flipcards. Geef een nieuwe `key` mee om opnieuw te beginnen. */
export default function CardSession({ cards, direction, autoplay, finished }) {
  const [ids] = useState(() => cards.map((c) => c.id));
  const session = useSessionQueue(ids);
  const card = cards.find((c) => c.id === session.current);
  if (!card) return <SessionDone count={ids.length} missed={session.missed} noun={['kaart', 'kaarten']}>{finished}</SessionDone>;
  return (
    <div className="mx-auto max-w-2xl">
      <SessionBar done={session.done} total={ids.length} />
      <FlipCard key={session.turn} card={card} direction={direction} autoplay={autoplay} announce={session.turn > 0} onGrade={session.grade} />
    </div>
  );
}
