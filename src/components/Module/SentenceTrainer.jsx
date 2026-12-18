import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Eye, Headphones, Languages, Lightbulb, List, Maximize, Play, Puzzle, Repeat, RotateCcw } from 'lucide-react';
import FocusShell, { Choice, SessionDone, SetupPanel, Stage, ThumbZone } from '../Layout/FocusShell.jsx';
import AnimatedTabs from '../ui/AnimatedTabs.jsx';
import AudioPill from '../ui/AudioPill.jsx';
import Breakdown from '../ui/Breakdown.jsx';
import Collapse from '../ui/Collapse.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { Key, PlayButton, RatePicker, Spanish, StatusBadge, Toggle, useKeys, VoiceNotice, VoicePicker } from '../ui.jsx';
import { player, SLOW_RATE, useAudioPlayer } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf, useProgress } from '../../hooks/useProgress.js';
import { useExerciseKeys } from '../../hooks/useKeys.js';
import { closeSession, openSession } from '../../lib/route.js';
import { toAudio } from '../../lib/session.js';

const LEVELS = { 1: 'Makkelijk', 2: 'Gemiddeld', 3: 'Pittig' };
const SELECTIONS = [['all', 'Alle zinnen'], ['todo', 'Nog niet beheerst'], ['struggle', 'Struikelblokken']];
const VIEWS = [{ id: 'focus', label: 'Focus', icon: Maximize }, { id: 'lijst', label: 'Lijst', icon: List }];

/** Een uitklapbaar deel onder de zin, zoals Uitleg in de feedbacklade. */
function Part({ title, icon: Icon, open: initial = false, children }) {
  const [open, setOpen] = useState(initial);
  return (
    <section className="border-t border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 text-left font-semibold">
        <Icon className="size-5 shrink-0 text-muted" aria-hidden /> <span className="flex-1">{title}</span>
        <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <Collapse open={open}><div className="pb-5">{children}</div></Collapse>
    </section>
  );
}

function LinkedWords({ words }) {
  const [open, setOpen] = useState(null);
  if (!words.length) return null;
  return (
    <section>
      <div className="grid items-start gap-2 sm:grid-cols-2">
        {words.map((w) => (
          <button key={w.id} type="button" aria-expanded={open === w.id} onClick={() => { setOpen(open === w.id ? null : w.id); if (open !== w.id) player.play(w); }} className="option min-h-12 p-3.5 hover:border-brand">
            <Spanish es={w.es} gender={w.gender} className="es text-lg" /> <span className="text-muted">{w.nl}</span>
            <Collapse as="span" open={open === w.id} className="pt-2 text-sm"><span lang="es" className="es text-base">{w.exampleEs}</span> <span className="text-muted">{w.exampleNl}</span><span className="mt-1 block">{w.note}</span></Collapse>
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * Eén zin: luisteren, tekst tonen, vertalen en ontleden, met de knoppen onderaan. Geef per zin een nieuwe `key` mee.
 * Vrij oefenen: wat je hier doet, verandert niets aan het herhaalschema.
 */
function SentenceCard({ sentence, words, blind, last, onNext, children }) {
  const [shown, setShown] = useState(false); // Spaanse tekst zichtbaar in blinde modus
  const [understood, setUnderstood] = useState(false); // vertaling en uitleg zichtbaar
  const textVisible = !blind || shown;
  const translate = () => { setUnderstood(true); setShown(true); progress.practise(); };
  useExerciseKeys({
    replay: () => player.play(toAudio(sentence), { loopable: true }),
    slow: () => player.play(toAudio(sentence), { loopable: true, rate: SLOW_RATE }),
    enter: understood ? onNext : translate,
  });
  const audio = toAudio(sentence);
  const linked = sentence.linkedWordIds.map((id) => words.get(id)).filter(Boolean);
  return (
    <>
      <Stage>
        {children}
        <article className="panel p-5 sm:p-9">
          <div className="flex min-h-32 flex-col justify-center">
            {textVisible
              ? <p lang="es" className="es enter text-3xl text-balance sm:text-[2.5rem] sm:leading-tight">{sentence.es}</p>
              : (
                <div>
                  <p className="font-display text-2xl font-semibold text-muted">Luister eerst. Wat heb je verstaan?</p>
                  <button type="button" className="-ml-1 mt-1 inline-flex min-h-12 items-center gap-2 rounded-xl px-1 font-semibold text-brand underline-offset-4 hover:underline" onClick={() => setShown(true)}>
                    <Eye className="size-5" aria-hidden /> Toon de Spaanse tekst
                  </button>
                </div>
              )}
            <Collapse open={understood}><p className="pt-3 text-xl text-muted">{sentence.nl}</p></Collapse>
          </div>
          <div className="mt-5 flex items-start gap-2">
            <AudioPill item={audio} className="min-w-0 max-w-sm flex-1"
              onPlay={() => player.play(audio, { loopable: true })} onSlow={() => player.play(audio, { loopable: true, rate: SLOW_RATE })} />
            <Repeater />
          </div>
          <Collapse open={understood}>
            <div className="mt-3">
              <Part title="Zin in stukjes" icon={Puzzle} open><div className="[&_h3]:sr-only"><Breakdown id={sentence.id} chunks={sentence.wordBreakdown} /></div></Part>
              {sentence.literalNl && <Part title="Letterlijk, woord voor woord" icon={Languages}><p className="text-lg">{sentence.literalNl}</p></Part>}
              {sentence.grammarTip && <Part title="Grammatica-tip" icon={Lightbulb}><p className="rounded-2xl bg-accent-soft p-4">{sentence.grammarTip}</p></Part>}
              {linked.length > 0 && <Part title="Woorden uit deze module" icon={BookOpen}><LinkedWords words={linked} /></Part>}
            </div>
          </Collapse>
        </article>
      </Stage>
      <ThumbZone>
        {understood
          ? <TactileButton className="btn-primary enter min-h-14 w-full text-lg" onClick={onNext}>{last ? 'Afronden' : 'Volgende zin'} <ArrowRight className="size-5" aria-hidden /> <Key>Enter</Key></TactileButton>
          : <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={translate}><Languages className="size-5" aria-hidden /> Vertaal &amp; begrijp <Key>Enter</Key></TactileButton>}
      </ThumbZone>
    </>
  );
}

/** Herhaal de zin steeds opnieuw, met een korte pauze. */
function Repeater() {
  const audio = useAudioPlayer();
  return (
    <TactileButton aria-pressed={audio.loop} aria-label="Herhaal de zin" title="Herhaal de zin met 2 seconden pauze" onClick={() => audio.setLoop(!audio.loop)}
      className={`btn btn-icon mt-1 size-12 rounded-full border ${audio.loop ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:border-control'}`}><Repeat className="size-5" aria-hidden /></TactileButton>
  );
}

function Focus({ module, sentences, words }) {
  const { items, settings, set } = useProgress();
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(false);
  const sentence = sentences[pos];
  const last = pos === sentences.length - 1;

  useEffect(() => { if (settings.blind) player.play(toAudio(sentences[0]), { loopable: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- alleen bij de start

  const go = (step) => {
    const next = pos + step;
    if (done || next < 0 || next >= sentences.length) return;
    setPos(next);
    if (settings.blind) player.play(toAudio(sentences[next]), { loopable: true });
    else player.stop();
  };
  const next = () => {
    if (done) return;
    if (last) { player.stop(); setDone(true); } else go(1);
  };

  useKeys(done ? {} : {
    ArrowRight: () => go(1), ArrowLeft: () => go(-1),
  });

  return (
    <FocusShell label={`Zinnen: ${module.title}`} pos={pos + 1} done={done ? sentences.length : pos} total={sentences.length} step={done ? 'klaar' : pos}
      options={<Toggle checked={settings.blind} onChange={(blind) => set({ blind })}>Blind luisteren</Toggle>}>
      {done ? (
        <SessionDone score={1} actions={<>
          <TactileButton className="btn-primary" onClick={() => { setPos(0); setDone(false); }}><RotateCcw className="size-5" aria-hidden /> Nog een ronde</TactileButton>
          <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
        </>}><p>Dit was de laatste zin. Je dagelijkse sessie kijkt zelf welke zinnen je nog eens nodig hebt.</p></SessionDone>
      ) : (
        <motion.div key={sentence.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="flex flex-1 flex-col">
          <SentenceCard sentence={sentence} words={words} blind={settings.blind} last={last} onNext={next}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <TactileButton className="btn btn-icon rounded-full hover:bg-sunken" aria-label="Vorige zin" disabled={pos === 0} onClick={() => go(-1)}><ChevronLeft className="size-6" aria-hidden /></TactileButton>
              <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted">{LEVELS[sentence.difficulty]} <StatusBadge id={sentence.id} items={items} /></p>
              <TactileButton className="btn btn-icon rounded-full hover:bg-sunken" aria-label="Volgende zin" disabled={last} onClick={() => go(1)}><ChevronRight className="size-6" aria-hidden /></TactileButton>
            </div>
          </SentenceCard>
          <p className="hidden justify-center gap-4 pb-4 text-sm text-muted md:flex"><span><Key>←</Key> <Key>→</Key> bladeren</span><span><Key>Spatie</Key> opnieuw horen</span><span><Key>Shift</Key> <Key>Spatie</Key> traag</span></p>
        </motion.div>
      )}
    </FocusShell>
  );
}

function SentenceList({ sentences }) {
  const { items } = useProgress();
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2"><VoicePicker /><RatePicker /></div>
      <ul className="panel">
        {sentences.map((s) => (
          <li key={s.id} className="lazy-row grid grid-cols-[auto_1fr] items-start gap-4 border-b border-line p-4 last:border-0 sm:p-5 md:grid-cols-[auto_1fr_auto]">
            <PlayButton item={toAudio(s)} />
            <div>
              <p lang="es" className="es text-xl">{s.es}</p>
              <button type="button" aria-expanded={open.has(s.id)} className="min-h-12 text-sm font-semibold text-brand underline-offset-4 hover:underline" onClick={() => toggle(s.id)}>{open.has(s.id) ? 'Verberg vertaling' : 'Toon vertaling'}</button>
              <Collapse open={open.has(s.id)} className="pb-2 text-muted">{s.nl}</Collapse>
            </div>
            <div className="max-md:col-start-2"><StatusBadge id={s.id} items={items} /></div>
          </li>
        ))}
      </ul>
      <VoiceNotice floating />
    </>
  );
}

export default function SentenceTrainer({ module, session }) {
  const { settings, set } = useProgress();
  const [selection, setSelection] = useState('all');
  const words = useMemo(() => new Map(module.words.map((w) => [w.id, w])), [module]);
  const sentences = useMemo(() => {
    const { items } = progress.get();
    return module.sentences.filter((s) => selection === 'all' || (selection === 'todo' ? statusOf(items, s.id) !== 'mastered' : statusOf(items, s.id) === 'struggle'));
  }, [module, selection, session]); // eslint-disable-line react-hooks/exhaustive-deps -- elke sessie kiest opnieuw
  const view = settings.sentenceView;

  if (session && sentences.length) return <Focus module={module} sentences={sentences} words={words} />;

  const none = !sentences.length && (
    <div className="rounded-2xl bg-sunken p-4 text-center">
      <p>{selection === 'struggle' ? 'Je hebt geen struikelblokken bij deze zinnen.' : 'Je beheerst alle zinnen van deze module.'}</p>
      <TactileButton className="btn-plain mt-3" onClick={() => { setSelection('all'); closeSession(); }}>Alle zinnen tonen</TactileButton>
    </div>
  );
  const select = <Choice label="Welke zinnen" value={selection} onChange={(v) => { player.stop(); setSelection(v); }} options={SELECTIONS} />;
  return (
    <>
      <AnimatedTabs label="Weergave" options={VIEWS} value={view} onChange={(id) => { player.reset(); set({ sentenceView: id }); }} className="mx-auto mb-5 max-w-xs" />
      {view === 'focus' ? (
        <SetupPanel icon={Headphones} title="Volledige zinnen" text="Luister naar een zin, ontdek wat hij betekent en bekijk hem stukje voor stukje. Dit is vrij oefenen: het verandert niets aan je herhaalschema."
          action={none || <TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {sentences.length} {sentences.length === 1 ? 'zin' : 'zinnen'}</TactileButton>}>
          {select}
          <div><span className="text-sm font-semibold text-muted">Stem</span><VoicePicker className="mt-1 block" /></div>
          <Toggle checked={settings.blind} onChange={(blind) => set({ blind })}>Blind luisteren: eerst horen, dan pas lezen</Toggle>
        </SetupPanel>
      ) : <><div className="mb-3">{select}</div>{none || <SentenceList sentences={sentences} />}</>}
    </>
  );
}
