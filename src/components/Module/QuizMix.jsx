import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RotateCcw, Volume2, X } from 'lucide-react';
import { Key, Spanish, useKeys, VoiceNotice } from '../ui.jsx';
import { player } from '../../hooks/useAudioPlayer.js';
import { progress, statusOf } from '../../hooks/useProgress.js';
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
          ? <button type="button" className="btn-primary size-20 rounded-full p-0" aria-label="Luister opnieuw" onClick={() => player.play(q.item)}><Volume2 className="size-8" aria-hidden /></button>
          : <p lang={['meaning', 'article'].includes(q.kind) ? 'es' : 'nl'} className="font-display text-4xl font-bold text-balance sm:text-5xl">
              {q.kind === 'meaning' ? q.item.es : q.kind === 'article' ? `… ${splitArticle(q.item.es)[1]}` : q.item.nl}
            </p>}
      </div>

      {q.options ? (
        <div className={`grid gap-3 ${q.kind === 'article' ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
          {q.options.map((o, i) => {
            const state = !result ? 'border-line bg-surface hover:border-brand' : o === q.answer ? 'border-brand bg-brand-soft' : o === result.given ? 'border-la bg-la-soft' : 'border-line opacity-50';
            return (
              <button key={o} type="button" lang={lang} disabled={!!result} onClick={() => onAnswer(o === q.answer ? 'exact' : 'wrong', o)}
                className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-lg font-semibold transition disabled:cursor-default ${state}`}>
                <Key>{i + 1}</Key> {o}
              </button>
            );
          })}
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (!result && text.trim()) onAnswer(checkAnswer(text, q.accepted), text); }}>
          <div className="flex gap-2">
            <input ref={input} lang="es" value={text} readOnly={!!result} onChange={(e) => setText(e.target.value)} aria-label="Jouw antwoord" autoComplete="off" autoCapitalize="off" spellCheck={false} className="field min-h-14 w-full min-w-0 text-xl" />
            {!result && <button type="submit" className="btn-primary" disabled={!text.trim()}>Controleer</button>}
          </div>
          {!result && <div className="mt-3 flex flex-wrap justify-center gap-1.5">{SPECIAL.map((c) => <button key={c} type="button" className="btn-plain w-12 px-0 text-lg" aria-label={`Voeg ${c} in`} onClick={() => insert(c)}>{c}</button>)}</div>}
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

export default function QuizMix({ module }) {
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

  const pick = (i) => { const o = q?.options?.[i]; if (o && !result) answer(o === q.answer ? 'exact' : 'wrong', o); };
  useKeys({ 1: () => pick(0), 2: () => pick(1), 3: () => pick(2), 4: () => pick(3), r: () => q && (q.kind === 'listen' || q.kind === 'meaning' || result) && player.play(q.item) });

  if (!q)
    return (
      <div className="panel enter mx-auto max-w-2xl p-8 sm:p-10">
        <h2 className="text-center text-3xl font-bold">{quiz.length - wrong.length} van {quiz.length} goed</h2>
        {wrong.length > 0 && (
          <div className="mt-6">
            <h3 className="font-bold">Kijk hier nog eens naar</h3>
            <ul className="mt-2 divide-y divide-line">{wrong.map((w) => <li key={w.id} className="grid grid-cols-2 gap-4 py-2"><Spanish es={w.es} gender={w.gender} className="font-semibold" /><span className="text-muted">{w.nl}</span></li>)}</ul>
          </div>
        )}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-primary" onClick={restart}><RotateCcw className="size-5" aria-hidden /> Nieuwe quiz</button>
          <a className="btn-plain" href="#/beginner">Naar het overzicht</a>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-3 text-center text-sm text-muted tabular-nums">Vraag {pos + 1} van {quiz.length}</p>
      <div key={pos} className="panel enter p-5 text-center sm:p-8"><Question q={q} result={result} onAnswer={answer} /></div>
      <div className="mt-4 min-h-28" aria-live="polite">
        {result && (
          <div className={`enter flex flex-wrap items-center gap-4 rounded-2xl p-4 ${good ? 'bg-brand-soft' : 'bg-la-soft'}`}>
            {good ? <Check className="size-7 text-brand" aria-hidden /> : <X className="size-7 text-la" aria-hidden />}
            <div className="min-w-40 flex-1">
              <p className="font-bold">{FEEDBACK[result.verdict]}</p>
              <p><span lang="es" className="font-semibold">{q.item.es}</span> <span className="text-muted">{q.item.nl}</span></p>
            </div>
            <button ref={nextButton} type="button" className="btn-primary" onClick={next}>{pos === quiz.length - 1 ? 'Bekijk resultaat' : 'Volgende'} <ArrowRight className="size-5" aria-hidden /></button>
          </div>
        )}
      </div>
      <VoiceNotice ids={[q.item.id]} />
    </div>
  );
}
