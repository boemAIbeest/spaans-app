import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Languages, List, Maximize, Pause, Play, Repeat, RotateCcw } from 'lucide-react';
import { GradeBar, Key, PlayButton, RatePicker, Spanish, StatusButtons, Toggle, useKeys, useScrollOnChange, VoiceNotice, VoicePicker } from '../ui.jsx';
import { player, useAudioPlayer } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf, useProgress } from '../../hooks/useProgress.js';
import { toAudio } from '../../lib/session.js';

const LEVELS = { 1: 'Makkelijk', 2: 'Gemiddeld', 3: 'Pittig' };
const SELECTIONS = { all: 'Alle zinnen', todo: 'Nog niet begrepen', difficult: 'Nog lastig' };

function AudioControls({ sentence }) {
  const audio = useAudioPlayer();
  const mine = audio.id === sentence.id;
  const busy = mine && ['loading', 'playing', 'waiting'].includes(audio.status);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button type="button" className="btn-plain btn-icon" aria-label="Speel opnieuw vanaf het begin" onClick={() => audio.play(toAudio(sentence), { loopable: true })}><RotateCcw className="size-5" aria-hidden /></button>
      <button type="button" className="btn-primary size-16 rounded-full p-0" aria-label={busy ? 'Pauzeer' : 'Speel af'} onClick={() => audio.toggle(toAudio(sentence), { loopable: true })}>
        {busy ? <Pause className="size-7 fill-current" aria-hidden /> : <Play className="ml-1 size-7 fill-current" aria-hidden />}
      </button>
      <button type="button" aria-pressed={audio.loop} aria-label="Herhaal zin" title="Herhaal de zin met 2 seconden pauze" onClick={() => audio.setLoop(!audio.loop)}
        className={`btn btn-icon border ${audio.loop ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:bg-sunken'}`}><Repeat className="size-5" aria-hidden /></button>
      <RatePicker />
    </div>
  );
}

function Breakdown({ sentence }) {
  const [active, setActive] = useState(null);
  const [all, setAll] = useState(false);
  const speak = (part, i) => player.play({ id: `${sentence.id}-deel-${i}`, es: part.es.replace(/[¿?¡!.,«»]/g, ''), audio: null });
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="font-bold">Zin in stukjes</h3>
        <Toggle checked={all} onChange={setAll}>Alles onder elkaar</Toggle>
      </div>
      {all ? (
        <dl className="mt-1 divide-y divide-line">
          {sentence.wordBreakdown.map((p, i) => (
            <div key={i} className="grid grid-cols-2 gap-4 py-2"><dt lang="es" className="font-semibold">{p.es}</dt><dd>{p.nl}</dd></div>
          ))}
        </dl>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap gap-2">
            {sentence.wordBreakdown.map((p, i) => (
              <button key={i} type="button" lang="es" aria-pressed={active === i} onClick={() => { setActive(i); speak(p, i); }}
                className={`min-h-12 rounded-lg px-3 text-lg font-semibold transition ${active === i ? 'bg-brand text-on-brand' : 'bg-sunken hover:bg-brand-soft'}`}>{p.es}</button>
            ))}
          </div>
          <p className="mt-2 min-h-7 text-lg" aria-live="polite">{active === null ? <span className="text-base text-muted">Klik op een stukje voor de betekenis.</span> : sentence.wordBreakdown[active].nl}</p>
        </>
      )}
    </section>
  );
}

function LinkedWords({ words }) {
  const [open, setOpen] = useState(null);
  if (!words.length) return null;
  return (
    <section>
      <h3 className="font-bold">Woorden uit deze module</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {words.map((w) => (
          <button key={w.id} type="button" aria-expanded={open === w.id} onClick={() => { setOpen(open === w.id ? null : w.id); if (open !== w.id) player.play(w); }}
            className="rounded-xl border border-line p-3 text-left transition hover:border-brand">
            <Spanish es={w.es} gender={w.gender} className="font-bold" /> <span className="text-muted">{w.nl}</span>
            {open === w.id && <span className="enter mt-2 block text-sm"><span lang="es">{w.exampleEs}</span> <span className="text-muted">{w.exampleNl}</span><span className="mt-1 block">{w.note}</span></span>}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Eén zin: luisteren, tekst tonen, vertalen en ontleden. Geef per zin een nieuwe `key` mee. */
export function SentenceCard({ sentence, words, blind, onUnderstood }) {
  const [shown, setShown] = useState(false); // Spaanse tekst zichtbaar in blinde modus
  const [understood, setUnderstood] = useState(false); // vertaling en uitleg zichtbaar
  const textVisible = !blind || shown;
  return (
    <article className="panel enter p-5 sm:p-8">
      <AudioControls sentence={sentence} />
      <div className="mt-2"><VoiceNotice ids={[sentence.id]} /></div>
      <VoicePicker item={sentence} className="mx-auto mt-1 block w-72 max-w-full" />

      <div className="flex min-h-32 items-center justify-center py-5 text-center">
        {textVisible
          ? <p lang="es" className="enter font-display text-3xl leading-snug font-bold text-balance sm:text-4xl">{sentence.es}</p>
          : <div><p className="mb-4 text-lg text-muted">Luister eerst. Wat heb je verstaan?</p>
              <button type="button" className="btn-plain" onClick={() => setShown(true)}><Eye className="size-5" aria-hidden /> Toon Spaanse tekst</button></div>}
      </div>

      {understood ? (
        <div className="enter space-y-7 border-t border-line pt-6">
          <section><h3 className="font-bold">Natuurlijke vertaling</h3><p className="mt-1 text-xl">{sentence.nl}</p></section>
          <section><h3 className="font-bold">Letterlijk, woord voor woord</h3><p className="mt-1 text-lg text-muted">{sentence.literalNl}</p></section>
          <Breakdown sentence={sentence} />
          <section className="rounded-xl bg-brand-soft p-4"><h3 className="font-bold">Grammatica-tip</h3><p className="mt-1">{sentence.grammarTip}</p></section>
        </div>
      ) : (
        <button type="button" className="btn-plain w-full" onClick={() => { setUnderstood(true); setShown(true); onUnderstood?.(); }}><Languages className="size-5" aria-hidden /> Vertaal &amp; Begrijp (Nederlands)</button>
      )}
      {textVisible && <div className="mt-7"><LinkedWords words={sentence.linkedWordIds.map((id) => words.get(id)).filter(Boolean)} /></div>}
    </article>
  );
}

function Focus({ sentences, words }) {
  const { items, settings } = useProgress();
  const [pos, setPos] = useState(0);
  const sentence = sentences[pos];
  const status = statusOf(items, sentence.id);
  const last = pos === sentences.length - 1;
  const top = useScrollOnChange(pos);

  const go = (step) => {
    const next = pos + step;
    if (next < 0 || next >= sentences.length) return;
    setPos(next);
    if (settings.blind) player.play(toAudio(sentences[next]), { loopable: true });
    else player.stop();
  };
  const rate = (grade) => { progress.grade(sentence.id, grade); if (!last) go(1); };

  useKeys({
    ArrowRight: () => go(1), ArrowLeft: () => go(-1),
    1: () => rate('again'), 2: () => rate('hard'), 3: () => rate('good'), 4: () => rate('easy'),
    r: () => player.play(toAudio(sentence), { loopable: true }),
    Space: () => player.toggle(toAudio(sentence), { loopable: true }),
  });

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <button type="button" className="btn-plain" disabled={pos === 0} onClick={() => go(-1)}><ChevronLeft className="size-5" aria-hidden /> Vorige</button>
        <p className="text-center text-sm text-muted tabular-nums" aria-live="polite">Zin {pos + 1} van {sentences.length}<br />{LEVELS[sentence.difficulty]}</p>
        <button type="button" className="btn-plain" disabled={last} onClick={() => go(1)}>Volgende <ChevronRight className="size-5" aria-hidden /></button>
      </div>
      <SentenceCard key={sentence.id} sentence={sentence} words={words} blind={settings.blind} />
      <p className="mt-5 mb-2 text-center font-medium">Hoe goed begreep je deze zin?</p>
      <GradeBar id={sentence.id} onGrade={rate} />
      <p className="mt-3 text-center text-sm text-muted" role="status">
        {{ learned: 'Je hebt deze zin begrepen.', difficult: 'Deze zin komt snel terug in je dagelijkse training.', learning: 'Je bent deze zin aan het leren.', new: 'Nog niet beoordeeld.' }[status]}
        {last && status !== 'new' && ' Dit was de laatste zin van deze selectie.'}
      </p>
      <p className="mt-3 hidden justify-center gap-4 text-sm text-muted md:flex"><span><Key>←</Key> <Key>→</Key> bladeren</span><span><Key>Spatie</Key> afspelen</span><span><Key>R</Key> opnieuw</span></p>
    </div>
  );
}

function SentenceList({ sentences }) {
  const { items } = useProgress();
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-3"><VoicePicker className="w-72 max-w-full" /><RatePicker /></div>
      <ul className="panel">
        {sentences.map((s) => (
          <li key={s.id} className="lazy-row grid grid-cols-[auto_1fr] items-start gap-4 border-b border-line p-4 last:border-0 md:grid-cols-[auto_1fr_auto]">
            <PlayButton item={toAudio(s)} />
            <div>
              <p lang="es" className="text-lg font-semibold">{s.es}</p>
              {open.has(s.id) ? <p className="enter mt-1 text-muted">{s.nl}</p>
                : <button type="button" className="mt-1 min-h-8 font-medium text-brand underline-offset-4 hover:underline" onClick={() => toggle(s.id)}>Toon vertaling</button>}
            </div>
            <div className="max-md:col-start-2"><StatusButtons id={s.id} items={items} knownLabel="Begrepen" hardLabel="Nog lastig" /></div>
          </li>
        ))}
      </ul>
      <VoiceNotice floating />
    </>
  );
}

export default function SentenceTrainer({ module }) {
  const { settings, set } = useProgress();
  const [selection, setSelection] = useState('all');
  const words = useMemo(() => new Map(module.words.map((w) => [w.id, w])), [module]);
  const sentences = useMemo(() => {
    const { items } = progress.get();
    return module.sentences.filter((s) => selection === 'all' || (selection === 'todo' ? statusOf(items, s.id) !== 'learned' : statusOf(items, s.id) === 'difficult'));
  }, [module, selection]);
  const view = settings.sentenceView;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
        <div role="group" aria-label="Weergave" className="flex rounded-xl bg-sunken p-1">
          {[['focus', 'Focus', Maximize], ['lijst', 'Lijst', List]].map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { player.reset(); set({ sentenceView: id }); }}
              className={`flex min-h-9 items-center gap-2 rounded-lg px-3 font-semibold ${view === id ? 'bg-surface shadow-sm' : 'text-muted hover:text-ink'}`}><Icon className="size-4" aria-hidden /> {label}</button>
          ))}
        </div>
        <label><span className="sr-only">Selectie</span>
          <select className="field" value={selection} onChange={(e) => { player.stop(); setSelection(e.target.value); }}>
            {Object.entries(SELECTIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {view === 'focus' && <Toggle checked={settings.blind} onChange={(blind) => set({ blind })}>Blind luisteren</Toggle>}
      </div>
      {!sentences.length ? (
        <div className="panel mx-auto max-w-2xl p-10 text-center">
          <p className="text-lg">{selection === 'difficult' ? 'Je hebt geen zinnen als lastig gemarkeerd.' : 'Je hebt alle zinnen van deze module begrepen.'}</p>
          <button type="button" className="btn-plain mt-4" onClick={() => setSelection('all')}>Alle zinnen tonen</button>
        </div>
      ) : view === 'focus' ? <Focus key={selection} sentences={sentences} words={words} /> : <SentenceList sentences={sentences} />}
    </>
  );
}
