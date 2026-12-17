import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, CheckCheck, ChevronDown, CirclePlus, Lightbulb, Minus, PenLine, SpellCheck, X } from 'lucide-react';
import { ShellFooter } from '../Layout/FocusShell.jsx';
import Breakdown from '../ui/Breakdown.jsx';
import Collapse from '../ui/Collapse.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { Key, PlayButton } from '../ui.jsx';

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
  clean: { title: 'Goed gedaan', Icon: CheckCheck, box: 'bg-good-soft', text: 'text-good' },
  friction: { title: 'Goed, met wat moeite', Icon: Check, box: 'bg-good-soft', text: 'text-good' },
  wrong: { title: 'Nog niet goed', Icon: X, box: 'bg-bad-soft', text: 'text-bad' },
};

/**
 * Uitslag van een oefening, in de vaste balk onderaan. Bij een fout staat de uitleg meteen open.
 * `outcome` is wat progress.attempt teruggeeft.
 */
export default function FeedbackDrawer({ exercise, result, outcome, onContinue }) {
  const { title, Icon, box, text } = LOOK[outcome.outcome];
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
      <motion.section ref={panel} tabIndex={-1} aria-label="Uitslag" initial={{ y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={SPRING}
        className={`flex max-h-[min(36rem,74dvh)] flex-col rounded-t-[2rem] text-ink shadow-float outline-none ${box}`}>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pt-5 pb-3">
          <div role="status" className="flex items-start gap-3">
            <Icon className={`size-8 shrink-0 ${text}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className={`text-lg font-bold ${text}`}>{title}</p>
              {result.verdict !== 'correct' && result.message && !/^nog niet goed\.?$/i.test(result.message) && <p>{result.message}</p>}
              {news && <p className="font-semibold">{news}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-surface p-3">
            {exercise.audio && <PlayButton item={exercise.audio} label="Luister opnieuw" />}
            <div className="min-w-0 flex-1">
              <p lang="es" className="es text-xl break-words"><span lang="nl" className="sr-only">Het goede antwoord: </span>{explanation.es}</p>
              <p className="text-muted">{explanation.nl}</p>
              {exercise.target !== explanation.es && <p lang="es" className="es mt-1 text-lg break-words">{exercise.target}</p>}
            </div>
            {exercise.audio && <ItemWaveform id={exercise.audio.id} bars={5} className="h-6 text-brand max-sm:hidden" />}
          </div>
          {showDiff && <div className="rounded-2xl bg-surface p-3"><p className="text-sm font-semibold text-muted">Jouw antwoord</p><Diff diff={result.diff} />{![explanation.es, exercise.target].includes(result.expected) && <p className="mt-2 text-sm text-muted">Vergeleken met: <span lang="es">{result.expected}</span></p>}</div>}
          {(explanation.literalNl || explanation.chunks?.length > 0 || explanation.grammarTip || explanation.note) && (
            <div className="rounded-2xl bg-surface px-3">
              <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center justify-between gap-3 text-left font-semibold">
                Uitleg <ChevronDown className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              <Collapse open={open} className="space-y-4 pb-4">
                {explanation.literalNl && <div><h3 className="font-bold">Letterlijk</h3><p className="mt-1">{explanation.literalNl}</p></div>}
                {explanation.chunks?.length > 0 && <Breakdown id={exercise.id} chunks={explanation.chunks} />}
                {explanation.grammarTip && <div className="rounded-2xl bg-accent-soft p-3"><h3 className="flex items-center gap-2 font-bold text-accent"><Lightbulb className="size-5" aria-hidden /> Grammatica-tip</h3><p className="mt-1">{explanation.grammarTip}</p></div>}
                {explanation.note && <div><h3 className="font-bold">Goed om te weten</h3><p className="mt-1">{explanation.note}</p></div>}
              </Collapse>
            </div>
          )}
        </div>
        <div className="px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={onContinue} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>Doorgaan <ArrowRight className="size-5" aria-hidden /> <Key>Enter</Key></TactileButton>
        </div>
      </motion.section>
    </ShellFooter>
  );
}
