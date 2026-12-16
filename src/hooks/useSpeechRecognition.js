import { useCallback, useEffect, useRef, useState } from 'react';
import { player } from './useAudioPlayer.js';

const START_MS = 6000; // zo lang mag het duren voordat de telefoon echt luistert
const LISTEN_MS = 20000;
const FINISH_MS = 4000; // na stoppen: zo lang wachten op de laatste tekst

// fallback: de oefenvorm waar je wel mee verder kunt.
const ERRORS = {
  'not-allowed': ['De microfoon is niet toegestaan. Je kunt typen, of de microfoon aanzetten in de instellingen van je telefoon.', 'type'],
  'audio-capture': ['Er is geen microfoon beschikbaar. Je kunt wel typen.', 'type'],
  'service-not-allowed': ['Spraakherkenning staat uit of werkt niet in deze app. Neem jezelf op en vergelijk zelf.', 'record'],
  'language-not-supported': ['Deze telefoon herkent geen Spaans. Neem jezelf op en vergelijk zelf.', 'record'],
  network: ['Geen verbinding met de spraakherkenning. Neem jezelf op en vergelijk zelf.', 'record'],
  stuck: ['De spraakherkenning reageert niet. Neem jezelf op en vergelijk zelf.', 'record'],
  'no-speech': ['Ik heb niets gehoord. Tik op de microfoon en probeer het nog eens.', null],
};

const getRecognition = () => (typeof window === 'undefined' ? undefined : window.SpeechRecognition || window.webkitSpeechRecognition);

/**
 * Plakt de deelresultaten aan elkaar. Android stuurt soms steeds langere versies van dezelfde zin
 * ('hola', 'hola me', 'hola me llamo') als losse resultaten: dan telt alleen de langste.
 */
export function joinResults(parts) {
  return parts.map((p) => p.trim()).filter(Boolean).reduce((text, part) => {
    const a = text.toLowerCase();
    const b = part.toLowerCase();
    if (b.startsWith(a)) return part;
    return a.startsWith(b) || a.endsWith(` ${b}`) ? text : `${text} ${part}`;
  }, '');
}

/**
 * Live spraakherkenning (es-ES), afgestemd op Android Chrome en iOS Safari.
 * Roep start() alleen aan vanuit een tik op een knop: anders weigert iOS de microfoon.
 *
 * status: idle | starting | listening | finishing | done
 * onFallback('record' | 'type') als herkennen hier niet gaat.
 */
export function useSpeechRecognition({ onFallback } = {}) {
  const [state, setState] = useState({ status: 'idle', transcript: '', error: null });
  const ref = useRef({ run: 0, rec: null, timer: null, release: null });
  const callback = useRef(onFallback);
  useEffect(() => { callback.current = onFallback; });

  const supported = !!getRecognition();

  /** Laat de microfoon los en negeert alles wat de herkenner daarna nog meldt. */
  const detach = useCallback(() => {
    const r = ref.current;
    r.run++;
    clearTimeout(r.timer);
    const { rec } = r;
    r.rec = null;
    try { rec?.abort(); } catch { /* was al gestopt */ }
    r.release?.();
    r.release = null;
  }, []);

  const clear = useCallback(() => { detach(); setState({ status: 'idle', transcript: '', error: null }); }, [detach]);

  const start = useCallback(() => {
    const Recognition = getRecognition();
    if (!Recognition) return callback.current?.('record');
    detach();
    const r = ref.current;
    const run = ++r.run;
    let transcript = '';
    const mine = () => run === r.run;

    const finish = (code) => {
      if (!mine()) return;
      detach();
      const [message, fallback] = (!transcript && ERRORS[code ?? 'no-speech']) || [];
      setState({ status: transcript ? 'done' : 'idle', transcript, error: message ?? null });
      if (fallback) callback.current?.(fallback);
    };
    const within = (ms, next) => { clearTimeout(r.timer); r.timer = setTimeout(() => mine() && next(), ms); };
    const wrapUp = () => {
      setState((s) => ({ ...s, status: 'finishing' }));
      try { r.rec?.stop(); } catch { /* al gestopt */ }
      within(FINISH_MS, () => finish());
    };
    r.wrapUp = wrapUp;

    const rec = new Recognition();
    rec.lang = 'es-ES';
    rec.continuous = false; // true loopt vast op telefoons
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      if (!mine()) return;
      setState((s) => ({ ...s, status: 'listening' }));
      within(LISTEN_MS, wrapUp);
    };
    rec.onresult = (e) => {
      if (!mine()) return;
      transcript = joinResults(Array.from(e.results, (x) => x[0].transcript));
      setState((s) => ({ ...s, transcript }));
    };
    rec.onerror = (e) => e.error !== 'aborted' && finish(ERRORS[e.error] ? e.error : 'stuck');
    rec.onend = () => finish();

    // Eerst de voice-over stil: op iOS kunnen afspelen en luisteren niet tegelijk.
    r.release = player.takeMicrophone(() => clear());
    r.rec = rec;
    setState({ status: 'starting', transcript: '', error: null });
    within(START_MS, () => finish('stuck'));
    try { rec.start(); } catch { finish('stuck'); }
    return undefined;
  }, [detach, clear]);

  const stop = useCallback(() => { if (ref.current.rec) ref.current.wrapUp(); }, []);

  useEffect(() => detach, [detach]);

  return { ...state, supported, busy: ['starting', 'listening', 'finishing'].includes(state.status), start, stop, clear };
}
