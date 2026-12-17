import { useRef, useState } from 'react';
import { Blocks, Check, Keyboard, LoaderCircle, Mic, Play, RotateCcw, Square, TriangleAlert, Voicemail } from 'lucide-react';
import AnimatedTabs from '../ui/AnimatedTabs.jsx';
import AudioWaveform from '../ui/AudioWaveform.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { Key } from '../ui.jsx';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition.js';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder.js';

// Gedeeld door de spreektrainer en het rollenspel: praten, opnemen of typen, en de feedback per woord.

const ACCENTS = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'];
export const MODES = {
  speak: { label: 'Praten', icon: Mic },
  record: { label: 'Opnemen', icon: Voicemail },
  type: { label: 'Typen', icon: Keyboard },
  build: { label: 'Blokjes', icon: Blocks },
};

// Onthouden zolang de app open is: lukt praten hier niet, dan begint de volgende zin meteen goed.
let remembered = null;

/** Praten, opnemen en typen in één. Gaat praten niet, dan schakelt hij zelf over naar wat wel werkt. */
export function useSpeaking() {
  const rec = useVoiceRecorder();
  const choose = (next) => { remembered = next; setModeState(next); };
  const speech = useSpeechRecognition({ onFallback: (to) => choose(to === 'record' && !rec.supported ? 'type' : to) });
  const [mode, setModeState] = useState(() => remembered ?? (speech.supported && navigator.onLine ? 'speak' : rec.supported ? 'record' : 'type'));
  const setMode = (next) => { speech.clear(); if (rec.status !== 'ready') rec.clear(); choose(next); };
  return { mode, setMode, speech, rec, notice: mode === 'speak' ? null : speech.error };
}

export const ModePicker = ({ mode, setMode, modes }) => (
  <AnimatedTabs stacked label="Manier van antwoorden" options={modes.map((id) => ({ id, ...MODES[id] }))} value={mode} onChange={setMode} />
);

export const Notice = ({ children }) => children && (
  <p className="flex items-start gap-2 rounded-2xl bg-warn-soft p-3 text-sm font-medium text-warn" role="alert">
    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {children}
  </p>
);

/** Grote microfoonknop met live de tekst die je telefoon verstaat. Rimpels laten zien dat hij luistert. */
export function SpeechPad({ speech }) {
  const { status, transcript, error, busy } = speech;
  const text = { idle: 'Tik en zeg de zin in het Spaans', starting: 'Microfoon gaat aan', listening: 'Ik luister, praat maar', finishing: 'Even verwerken', done: 'Dit heb ik verstaan' }[status];
  return (
    <div className="flex flex-col items-center px-2 pt-6 text-center">
      <div className="relative grid size-28 place-items-center">
        {status === 'listening' && [0, 1, 2].map((i) => (
          <span key={i} className={`ripple absolute inset-0 rounded-full border-2 ${i % 2 ? 'border-brand bg-brand/10' : 'border-accent bg-accent/10'}`} style={{ animationDelay: `${i * 0.8}s` }} aria-hidden />
        ))}
        <TactileButton aria-label={busy ? 'Stop met luisteren' : 'Begin met praten'} onClick={busy ? speech.stop : speech.start} disabled={status === 'finishing'}
          className={`relative grid size-28 place-items-center rounded-full shadow-float transition-colors ${busy ? 'bg-accent text-bg' : 'bg-brand text-on-brand'}`}>
          {status === 'starting' || status === 'finishing' ? <LoaderCircle className="size-10 animate-spin" aria-hidden /> : busy ? <Square className="size-9 fill-current" aria-hidden /> : <Mic className="size-11" aria-hidden />}
        </TactileButton>
      </div>
      <p className="mt-6 font-semibold" role="status">{text}</p>
      <p lang="es" className="es mt-2 min-h-9 text-2xl break-words">{transcript}</p>
      {error && <p className="mt-1 text-sm font-medium text-warn" role="alert">{error}</p>}
      <p className="mt-3 max-w-prose text-xs text-muted">Voor het herkennen kan je telefoon het geluid naar Google of Apple sturen. Wil je dat niet, kies dan Opnemen of Typen.</p>
    </div>
  );
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Jezelf opnemen en terugluisteren. Werkt ook zonder internet. */
export function RecorderPanel({ rec }) {
  const { status, error, seconds, maxSeconds, playing, supported } = rec;
  return (
    <div className="rounded-3xl bg-sunken p-4">
      {!supported ? (
        <p className="flex items-start gap-2 text-sm" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          Deze browser kan geen geluid opnemen. Je kunt de zin wel hardop zeggen en daarna typen of bouwen.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {status === 'idle' && (
            <TactileButton className="btn-primary min-h-16 w-full text-lg" onClick={rec.start}>
              <Mic className="size-5" aria-hidden /> Neem op <Key>M</Key>
            </TactileButton>
          )}
          {status === 'requesting' && (
            <TactileButton className="btn-plain" disabled>
              <LoaderCircle className="size-5 animate-spin" aria-hidden /> Wachten op toestemming
            </TactileButton>
          )}
          {status === 'recording' && (
            <>
              <TactileButton className="btn min-h-16 flex-1 border border-current/15 bg-accent-soft text-lg text-accent" onClick={rec.stop}>
                <Square className="size-5 fill-current" aria-hidden /> Stop <Key>M</Key>
              </TactileButton>
              <p className="flex items-center gap-2 font-semibold tabular-nums">
                <AudioWaveform active bars={5} className="h-6 text-accent" />
                <span className="sr-only">Je neemt op: </span>{clock(seconds)} <span className="font-normal text-muted">/ {clock(maxSeconds)}</span>
              </p>
            </>
          )}
          {status === 'ready' && (
            <>
              <TactileButton className="btn-plain" onClick={() => (playing ? rec.stopPlayback() : rec.play())}>
                {playing ? <Square className="size-5 fill-current" aria-hidden /> : <Play className="size-5 fill-current" aria-hidden />}
                {playing ? 'Stop' : 'Beluister je opname'}
              </TactileButton>
              <TactileButton className="btn-plain" onClick={rec.start}>
                <RotateCcw className="size-5" aria-hidden /> Opnieuw opnemen
              </TactileButton>
              <p className="text-sm text-muted tabular-nums">{clock(seconds)}</p>
            </>
          )}
        </div>
      )}
      <p className="mt-3 text-sm text-muted" role="status">
        {status === 'requesting' && 'Kies in je browser "Toestaan" om de microfoon te gebruiken.'}
        {status === 'recording' && 'Je neemt op. Zeg de zin hardop en druk daarna op Stop.'}
        {status === 'idle' && !error && supported && 'Zeg de zin hardop. Daarna kun je jezelf terugluisteren naast de voice-over.'}
      </p>
      {error && (
        <p className="mt-2 flex items-start gap-2 text-sm font-medium text-warn" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">Je opname blijft op je telefoon, en verdwijnt als je verdergaat.</p>
    </div>
  );
}

/** Tekstveld met lang="es": ook te vullen met de Spaanse dicteerknop van het telefoontoetsenbord. */
export function TypeInput({ text, setText, onEnter }) {
  const ref = useRef(null);
  const insert = (ch) => {
    const el = ref.current;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? start;
    setText(text.slice(0, start) + ch + text.slice(end));
    requestAnimationFrame(() => { el.focus({ preventScroll: true }); el.setSelectionRange(start + 1, start + 1); });
  };
  return (
    <div>
      <input ref={ref} type="text" lang="es" className="field min-h-14 w-full font-display text-xl" value={text} placeholder="Typ de zin in het Spaans"
        aria-label="Jouw Spaanse zin" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter(); } }} />
      <p className="mt-2 text-sm text-muted pointer-fine:hidden">Liever praten? Zet je toetsenbord op Spaans en tik op het microfoontje van je toetsenbord.</p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Speciale tekens">
        {ACCENTS.map((c) => (
          // mousedown tegenhouden zodat het tekstveld de focus (en de cursor) behoudt
          <button key={c} type="button" className="btn-plain w-12 px-0 font-display text-xl" aria-label={`Voeg ${c} in`}
            onMouseDown={(e) => e.preventDefault()} onClick={() => insert(c)}>{c}</button>
        ))}
      </div>
    </div>
  );
}

const WORD_STYLE = {
  ok: 'text-good',
  different: 'rounded bg-warn-soft px-1 text-warn underline decoration-wavy underline-offset-4',
  missing: 'rounded bg-bad-soft px-1 text-bad underline decoration-dashed underline-offset-4',
};

/** Score en per woord: groen = goed, oranje = je zei iets anders, rood = niet gehoord. */
export function WordFeedback({ result, input, spoken }) {
  const { verdict, score, words, extra } = result;
  const title = verdict === 'exact' ? 'Helemaal goed' : verdict === 'accent' ? (spoken ? 'Helemaal goed' : 'Goed, let nog even op de accenten') : score >= 80 ? 'Bijna goed' : score >= 50 ? 'Een deel klopt al' : 'Nog niet zoals het voorbeeld';
  const different = words.filter((w) => w.status === 'different');
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className={`flex items-center gap-2 text-lg font-bold ${score === 100 ? 'text-good' : ''}`} role="status">{score === 100 && <Check className="size-5" aria-hidden />} {title}</p>
        <p className={`rounded-2xl px-3 py-1 font-display text-2xl font-semibold tabular-nums ${score >= 80 ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`}><span className="sr-only">Score: </span>{score}%</p>
      </div>
      <p lang="es" className="es text-2xl leading-relaxed">
        {words.map((w, i) => (
          <span key={i}>{i > 0 && ' '}<span className={WORD_STYLE[w.status]}>{w.word}{w.status !== 'ok' && <span lang="nl" className="sr-only"> ({w.status === 'missing' ? 'niet gehoord' : `je zei ${w.heard}`})</span>}</span></span>
        ))}
      </p>
      <p className="text-sm text-muted">{spoken ? 'Verstaan' : 'Jouw zin'}: <span lang="es" className="font-semibold text-ink">{input}</span></p>
      {score < 100 && (
        <div className="text-sm text-muted">
          <p aria-hidden><span className={WORD_STYLE.ok}>goed</span>, <span className={WORD_STYLE.different}>anders</span>, <span className={WORD_STYLE.missing}>gemist</span></p>
          {different.length > 0 && <p className="mt-1" aria-hidden>{different.map((w) => `${w.word.replace(/[¿?¡!.,]/g, '')}: je zei "${w.heard}"`).join('; ')}</p>}
          {extra.length > 0 && <p className="mt-1">Extra gezegd: <span lang="es">{extra.join(' ')}</span></p>}
          <p className="mt-1">Een andere zin kan ook goed zijn, en de herkenning vergist zich soms. Beoordeel jezelf.</p>
        </div>
      )}
    </div>
  );
}
