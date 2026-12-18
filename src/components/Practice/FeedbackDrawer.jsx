import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCheck, ChevronDown, CirclePlus, Lightbulb, Minus, PenLine, SpellCheck, Sprout, X } from 'lucide-react';
import { ShellFooter } from '../Layout/FocusShell.jsx';
import Breakdown from '../ui/Breakdown.jsx';
import Collapse from '../ui/Collapse.jsx';
import AudioPill from '../ui/AudioPill.jsx';
import Celebrate from '../ui/Celebrate.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Key } from '../ui.jsx';

// Kleur is nooit het enige teken: elk soort verschil heeft ook een eigen lijn, icoon en woord.
const DIFF = {
  ok: { style: '' },
  accent: { style: 'rounded bg-warn-soft px-1 text-warn underline decoration-dotted underline-offset-4', label: 'Accent', Icon: SpellCheck },
  wrong: { style: 'rounded bg-bad-soft px-1 text-bad underline decoration-wavy underline-offset-4', label: 'Anders', Icon: PenLine },
  missing: { style: 'rounded border border-dashed border-current px-1 text-bad', label: 'Vergeten', Icon: CirclePlus },
  extra: { style: 'rounded bg-sunken px-1 text-muted line-through', label: 'Te veel', Icon: Minus },
};

/** Jouw antwoord woord voor woord. Met `reveal` staat erbij wat het had moeten zijn. */
export function Diff({ diff, reveal = true }) {
  const faults = diff.filter((d) => d.status !== 'ok');
  // Klopt er bijna niets, dan helpt een vergelijking per woord niet: toon alleen wat je zelf schreef.
  if (reveal && faults.length > 3 && faults.length > diff.length / 2)
    return <p lang="es" className="es text-xl break-words">{diff.filter((d) => d.status !== 'missing').map((d) => d.text).join(' ')}</p>;
  return (
    <div>
      <p lang="es" className="es text-xl leading-relaxed break-words">
        {diff.filter((d) => reveal || d.status !== 'missing').map((d, i) => <span key={i}>{i > 0 && ' '}<span className={DIFF[d.status].style}>{d.text}</span></span>)}
      </p>
      {reveal && faults.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {faults.map((d, i) => {
            const { label, Icon } = DIFF[d.status];
            return (
              <li key={i} className="flex items-start gap-2">
                <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words"><span className="font-semibold">{label}: </span><span lang="es">{d.text}</span>{d.expected && d.expected !== d.text && <>, moet zijn <strong lang="es">{d.expected}</strong></>}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const LOOK = {
  clean: { title: 'Goed gedaan', Icon: CheckCheck, box: 'bg-good-soft', text: 'text-good', mark: 'bg-good' },
  friction: { title: 'Goed, met wat moeite', Icon: Check, box: 'bg-good-soft', text: 'text-good', mark: 'bg-good' },
  wrong: { title: 'Nog niet goed', Icon: X, box: 'bg-bad-soft', text: 'text-bad', mark: 'bg-bad' },
};

/**
 * Uitslag van een oefening, in de vaste balk onderaan. Bij een fout staat de uitleg meteen open.
 * `outcome` is wat progress.attempt teruggeeft.
 */
export default function FeedbackDrawer({ exercise, result, outcome, onContinue }) {
  const { title, Icon, box, text, mark } = LOOK[outcome.outcome];
  const { explanation } = exercise;
  const wrong = outcome.outcome === 'wrong';
  const [open, setOpen] = useState(wrong);
  const panel = useRef(null);
  // De focus gaat naar het paneel en niet naar de knop: zo blijft Spatie 'opnieuw horen' en klapt het toetsenbord in.
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  const news = outcome.struggleCleared ? 'Dit is geen struikelblok meer.' : outcome.struggleStarted ? 'Dit staat nu bij je struikelblokken. Je krijgt het vaker en makkelijker terug.' : outcome.stageUp ? 'Je gaat hiermee een niveau omhoog.' : null;
  const showDiff = result.diff?.some((d) => d.status !== 'ok') && !!result.given;

  return (
    <ShellFooter>
      {/* De ruimte eromheen is er voor de schaduw; wat eronder uitsteekt wordt afgeknipt, zodat de pagina niet langer wordt. */}
      <div className="pointer-events-none -mt-10 overflow-clip pt-10 sm:-mx-10 sm:px-10">
        <motion.section ref={panel} tabIndex={-1} aria-label="Uitslag" initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          className="pointer-events-auto flex max-h-[min(38rem,76dvh)] flex-col overflow-hidden rounded-t-3xl bg-surface text-ink shadow-float outline-none">
          {/* Op een laag scherm of met heel grote letters schuift de kop mee, anders blijft er geen ruimte voor de uitleg over. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div role="status" className={`z-10 flex items-start gap-3 px-5 py-4 sm:px-12 [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:top-0 ${box}`}>
              <span className={`relative grid size-9 shrink-0 place-items-center rounded-full text-on-brand ${mark}`}><Icon className="size-5" strokeWidth={2.75} aria-hidden />{outcome.struggleCleared && <Celebrate />}</span>
              <div className="min-w-0 flex-1 self-center break-words">
                <p className={`font-display text-xl leading-tight font-semibold ${text}`}>{title}</p>
                {result.verdict !== 'correct' && result.message?.replace(/^nog niet goed\.?\s*/i, '') && <p className="mt-0.5">{result.message.replace(/^nog niet goed\.?\s*/i, '')}</p>}
                {news && <p className="mt-1 flex items-start gap-1.5 font-semibold">{!outcome.struggleStarted && <Sprout className={`mt-0.5 size-5 shrink-0 ${text}`} aria-hidden />}<span className="min-w-0">{news}</span></p>}
              </div>
            </div>
            <div className="divide-y divide-line px-5 sm:px-12">
              <div className="py-4">
                <p lang="es" className="es text-2xl leading-snug break-words"><span lang="nl" className="sr-only">Het goede antwoord: </span>{explanation.es}</p>
                <p className="mt-1 text-muted">{explanation.nl}</p>
                {exercise.target !== explanation.es && <p lang="es" className="es mt-2 text-lg break-words">{exercise.target}</p>}
                {exercise.audio && <AudioPill item={exercise.audio} className="mt-3" />}
              </div>
              {showDiff && <div className="py-4"><p className="mb-1 text-sm font-semibold text-muted">Jouw antwoord</p><Diff diff={result.diff} />{![explanation.es, exercise.target].includes(result.expected) && <p className="mt-2 text-sm text-muted">Vergeleken met: <span lang="es">{result.expected}</span></p>}</div>}
              {(explanation.literalNl || explanation.chunks?.length > 0 || explanation.grammarTip || explanation.note) && (
                <div>
                  <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left font-semibold">
                    Uitleg <ChevronDown className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  <Collapse open={open} className="space-y-4 pb-4">
                    {explanation.literalNl && <div><h3 className="font-bold">Letterlijk</h3><p className="mt-1">{explanation.literalNl}</p></div>}
                    {explanation.chunks?.length > 0 && <Breakdown id={exercise.id} chunks={explanation.chunks} />}
                    {explanation.grammarTip && <div className="rounded-2xl bg-accent-soft p-4"><h3 className="flex items-center gap-2 font-bold text-accent"><Lightbulb className="size-5" aria-hidden /> Grammatica-tip</h3><p className="mt-1">{explanation.grammarTip}</p></div>}
                    {explanation.note && <div><h3 className="font-bold">Goed om te weten</h3><p className="mt-1">{explanation.note}</p></div>}
                  </Collapse>
                </div>
              )}
            </div>
          </div>
          <div className="shrink-0 border-t border-line px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:px-12">
            <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={onContinue} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>Doorgaan <Key>Enter</Key></TactileButton>
          </div>
        </motion.section>
      </div>
    </ShellFooter>
  );
}
