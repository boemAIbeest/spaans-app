import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, ListChecks, Play, RotateCcw, Volume2, X } from 'lucide-react';
import FocusShell, { SessionDone, SetupPanel, Stage } from '../Layout/FocusShell.jsx';
import { ItemWaveform } from '../ui/AudioWaveform.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { SPRING } from '../ui/motion.js';
import { Key, Spanish, useKeys, VoiceNotice } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf } from '../../hooks/useProgress.js';
import { closeSession, openSession } from '../../lib/route.js';
import { buildQuiz } from '../../lib/session.js';
import { checkAnswer, splitArticle } from '../../lib/text.js';

const PROMPTS = {
  meaning: 'Wat betekent dit?',
  listen: 'Luister. Wat hoor je?',
  type: 'Typ het in het Spaans, met het lidwoord erbij als het een zelfstandig naamwoord is',
  article: 'El of la?',
  reverse: 'Hoe zeg je dit in het Spaans?',
};
const SPECIAL = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü'];

function Question({ q, onAnswer, result }) {
  const [text, setText] = useState('');
  const input = useRef(null);
  useEffect(() => {
    if (q.kind === 'listen') player.play(q.item);
    if (q.kind === 'type') input.current?.focus();
  }, [q]);

  const insert = (ch) => {
    const el = input.current;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    setText(text.slice(0, a) + ch + text.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + 1, a + 1); });
  };
  const lang = ['reverse', 'article'].includes(q.kind) ? 'es' : 'nl';

  return (
    <>
      <h2 className="text-lg font-medium text-muted">{PROMPTS[q.kind]}</h2>
      <div className="flex min-h-32 items-center justify-center py-5">
        {q.kind === 'listen'
          ? <div className="flex flex-col items-center gap-5"><ItemWaveform id={q.item.id} bars={9} className="h-9 text-brand" /><TactileButton className="btn-primary size-20 rounded-full p-0" aria-label="Luister opnieuw" onClick={() => player.play(q.item)}><Volume2 className="size-8" aria-hidden /></TactileButton></div>
          : <p lang={['meaning', 'article'].includes(q.kind) ? 'es' : 'nl'} className="font-display text-4xl leading-tight font-medium text-balance sm:text-5xl">
              {q.kind === 'meaning' ? q.item.es : q.kind === 'article' ? `… ${splitArticle(q.item.es)[1]}` : q.item.nl}
            </p>}
      </div>

      {q.options ? (
        <div className={`grid gap-3 ${q.kind === 'article' ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
          {q.options.map((o, i) => {
            const state = !result ? 'hover:border-brand' : o === q.answer ? 'border-good bg-good-soft text-good' : o === result.given ? 'border-bad bg-bad-soft text-bad' : 'opacity-50';
            return (
              <TactileButton key={o} lang={lang} disabled={!!result} onClick={() => onAnswer(o === q.answer ? 'exact' : 'wrong', o)}
                className={`option flex min-h-16 items-center gap-3 px-5 py-3 text-lg font-semibold disabled:cursor-default ${lang === 'es' ? 'es' : ''} ${state}`}>
                <Key>{i + 1}</Key> <span className="flex-1">{o}</span>
                {result && o === q.answer && <Check className="size-5 shrink-0" aria-hidden />}{result && o === result.given && o !== q.answer && <X className="size-5 shrink-0" aria-hidden />}
              </TactileButton>
            );
          })}
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (!result && text.trim()) onAnswer(checkAnswer(text, q.accepted), text); }}>
          <div className="flex gap-2">
            <input ref={input} lang="es" value={text} readOnly={!!result} onChange={(e) => setText(e.target.value)} aria-label="Jouw antwoord" autoComplete="off" autoCapitalize="off" spellCheck={false} className="field min-h-14 w-full min-w-0 font-display text-xl" />
            {!result && <button type="submit" className="btn-primary" disabled={!text.trim()}>Controleer</button>}
          </div>
          {!result && <div className="mt-3 flex flex-wrap justify-center gap-1.5">{SPECIAL.map((c) => <button key={c} type="button" className="btn-plain w-12 px-0 font-display text-xl" aria-label={`Voeg ${c} in`} onClick={() => insert(c)}>{c}</button>)}</div>}
        </form>
      )}
    </>
  );
}

const FEEDBACK = {
  exact: '¡Correcto!',
  accent: 'Goed! Let alleen nog op het accent.',
  article: 'Bijna: het lidwoord klopt nog niet.',
  wrong: 'Niet goed. Dit komt terug in je dagelijkse oefening.',
};

export default function QuizMix({ module, session }) {
  const make = () => buildQuiz(module, progress.get().items);
  const [quiz, setQuiz] = useState(make);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState(null);
  const [wrong, setWrong] = useState([]);
  const nextButton = useRef(null);
  const q = quiz[pos];
  const good = result && ['exact', 'accent'].includes(result.verdict);

  const answer = (verdict, given) => {
    if (result) return;
    setResult({ verdict, given });
    const correct = verdict === 'exact' || verdict === 'accent';
    // Herkennen uit vier opties is makkelijker dan zelf typen: alleen typen maakt een nieuw woord 'geleerd'.
    const known = statusOf(progress.get().items, q.item.id) === 'learned';
    progress.grade(q.item.id, correct ? (q.kind === 'type' || known ? 'good' : 'seen') : verdict === 'article' ? 'hard' : 'again');
    if (!correct) setWrong([...wrong, q.item]);
    if (q.kind !== 'listen') player.play(q.item);
  };
  const next = () => { player.stop(); setResult(null); setPos(pos + 1); };
  const restart = () => { setQuiz(make()); setPos(0); setWrong([]); setResult(null); };
  useEffect(() => { if (result) nextButton.current?.focus(); }, [result]);

  useEffect(() => { if (session) restart(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps -- elke start is een nieuwe quiz

  const pick = (i) => { const o = q?.options?.[i]; if (o && !result) answer(o === q.answer ? 'exact' : 'wrong', o); };
  useKeys(session ? { 1: () => pick(0), 2: () => pick(1), 3: () => pick(2), 4: () => pick(3), r: () => q && (q.kind === 'listen' || q.kind === 'meaning' || result) && player.play(q.item) } : {});

  if (!session)
    return (
      <SetupPanel icon={ListChecks} title="Quiz" text="Vertalen, luisteren, typen en el of la door elkaar. Wat fout gaat, komt terug in je dagelijkse sessie."
        action={<TactileButton className="btn-primary min-h-14 w-full text-lg" onClick={openSession}><Play className="size-5 fill-current" aria-hidden /> Start met {quiz.length} vragen</TactileButton>} />
    );

  return (
    <FocusShell label={`Quiz: ${module.title}`} pos={pos + 1} done={q ? pos + (result ? 1 : 0) : quiz.length} total={quiz.length} step={pos}>
      {!q ? (
        <SessionDone title={wrong.length ? '¡Bien hecho!' : '¡Perfecto!'} score={(quiz.length - wrong.length) / quiz.length} actions={<>
          <TactileButton className="btn-primary" onClick={restart}><RotateCcw className="size-5" aria-hidden /> Nieuwe quiz</TactileButton>
          <TactileButton className="btn-plain" onClick={closeSession}>Terug naar de module</TactileButton>
        </>}>
          <p>{quiz.length - wrong.length} van {quiz.length} goed</p>
          {wrong.length > 0 && (
            <div className="panel mt-6 p-5 text-left text-base text-ink">
              <h3 className="font-bold">Kijk hier nog eens naar</h3>
              <ul className="mt-2 divide-y divide-line">{wrong.map((w) => <li key={w.id} className="grid grid-cols-2 gap-4 py-2.5"><Spanish es={w.es} gender={w.gender} className="es text-lg" /><span className="self-center text-muted">{w.nl}</span></li>)}</ul>
            </div>
          )}
        </SessionDone>
      ) : (
        <>
          <Stage>
            <motion.div key={`${q.item.id}-${pos}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} className="text-center"><Question q={q} result={result} onAnswer={answer} /></motion.div>
            <div className="mt-4"><VoiceNotice ids={[q.item.id]} /></div>
          </Stage>
          <div className="sticky bottom-0 z-10 min-h-28" aria-live="polite">
            {result && (
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={SPRING}
                className={`-mx-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-t-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] ${good ? 'bg-good-soft' : 'bg-bad-soft'}`}>
                {good ? <Check className="size-8 text-good" aria-hidden /> : <X className="size-8 text-bad" aria-hidden />}
                <div className="min-w-40 flex-1">
                  <p className={`font-bold ${good ? 'text-good' : 'text-bad'}`}>{FEEDBACK[result.verdict]}</p>
                  <p><span lang="es" className="es text-lg">{q.item.es}</span>: {q.item.nl}</p>
                </div>
                <TactileButton ref={nextButton} className="btn-primary min-h-14 w-full sm:w-auto" onClick={next}>{pos === quiz.length - 1 ? 'Bekijk resultaat' : 'Volgende'} <ArrowRight className="size-5" aria-hidden /></TactileButton>
              </motion.div>
            )}
          </div>
        </>
      )}
    </FocusShell>
  );
}
