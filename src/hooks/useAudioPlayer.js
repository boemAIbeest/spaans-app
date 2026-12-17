import { useSyncExternalStore } from 'react';
import { progress } from './useProgress.js';
import { assetKey, resolveAssetPath } from '../utils/paths.js';
import { audioCandidates, browserVoice, eligibleVoices, otherExtension } from '../lib/voices.js';

// Eén speler voor de hele app, zodat er nooit twee stemmen door elkaar klinken.
// Volgorde: opname met de gekozen stem, dan een andere opname van dezelfde tekst,
// en pas als er geen enkele opname is de stem van de browser.

export const RATES = [0.7, 0.85, 1, 1.15];
/** Volgorde van de snelheidsknop: eerst rustiger, en pas op het laatst sneller. */
const RATE_CYCLE = [1, 0.85, 0.7, 1.15];
export const nextRate = (rate) => RATE_CYCLE[(RATE_CYCLE.indexOf(rate) + 1) % RATE_CYCLE.length];
export const SLOW_RATE = 0.7; // 'traag opnieuw horen', los van de ingestelde snelheid
export const RANDOM = 'random';
const LOOP_PAUSE_MS = 2000;
const RECHECK_MS = 20000; // tijdens het ontwikkelen: zo vaak kijken of er nieuwe opnames zijn

// status: idle | loading | playing | paused | waiting (pauze tussen twee herhalingen)
// source: file | speech | null      notice: missing | offline | no-voice | silent | null
// voiceId: de stem die je nu hoort  otherVoice: true als de gekozen stem deze tekst niet heeft
let state = { id: null, status: 'idle', source: null, notice: null, voiceId: null, otherVoice: false, loop: false, voices: [] };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

let token = 0; // elke nieuwe afspeelactie maakt callbacks van de vorige ongeldig
let audio = null;
let utterance = null; // referentie vasthouden: Chrome ruimt hem anders op en dan komt 'onend' nooit
let timer = null;
let current = null;

const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : undefined);
const rate = () => current?.rate ?? progress.get().settings.rate;
const randomOf = (list) => list[Math.floor(Math.random() * list.length)];

// Eén audio-element voor alles: iOS laat geluid na een laadpauze alleen toe op een element
// dat al eens tijdens een tik is gestart. Dat gebeurt in unlock().
const element = typeof Audio === 'undefined' ? null : new Audio();

/** Wav van 50 ms stilte. */
function silentClip() {
  const n = 400;
  const v = new DataView(new ArrayBuffer(44 + n));
  const text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  text(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}

function unlock() {
  for (const e of ['pointerup', 'click', 'keydown']) document.removeEventListener(e, unlock, true);
  if (audio) return;
  element.src = silentClip();
  element.play().catch(() => {});
  const s = synth();
  if (s && !s.speaking) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    s.speak(u);
  }
}
if (element) for (const e of ['pointerup', 'click', 'keydown']) document.addEventListener(e, unlock, true);

/** iOS: 'playback' klinkt ook met de stilteknop aan, 'play-and-record' geeft de microfoon ruimte. */
function audioSession(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* niet ondersteund */ }
}
let microphone = null; // functie die de lopende opname of spraakherkenning afrondt

let index = null; // { at, files: { 'audio/…mp3': versiecode } }, gemaakt door vite.config.js
async function audioFiles() {
  if (index && (import.meta.env.PROD || Date.now() - index.at < RECHECK_MS)) return index.files;
  try {
    const res = await fetch(resolveAssetPath('data/audio-index.json'), { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    index = { at: Date.now(), files: await res.json() };
  } catch {
    return index?.files ?? {};
  }
  return index.files;
}

/** Alle opnames die er nu zijn: [{ voiceId, path, version }]. Een wav in plaats van een mp3 is ook goed. */
async function availableRecordings(item) {
  const files = await audioFiles();
  return audioCandidates(item, state.voices).flatMap((c) => {
    const path = [c.path, otherExtension(c.path)].map(assetKey).find((p) => files[p]);
    return path ? [{ voiceId: c.voiceId, path, version: files[path] }] : [];
  });
}

let spanishVoice = null; // eenmalig opgezocht: zonder stemmen duurt dat bijna een seconde

/** Is er een opname van deze tekst die nu ook echt te horen is? Zonder internet telt alleen wat al bewaard is. */
async function hasRecording(item) {
  const recordings = await availableRecordings(item);
  if (!recordings.length || navigator.onLine) return recordings.length > 0;
  for (const { path, version } of recordings) {
    const url = `${resolveAssetPath(path)}?v=${version}`;
    if (clips.has(url) || await globalThis.caches?.match(url)) return true;
  }
  return false;
}

const clips = new Map(); // adres -> blob-adres van de laatst beluisterde opnames

/** Haalt de opname in één stuk op. Alleen dan kan de service worker hem bewaren voor zonder internet. */
async function loadClip({ path, version }) {
  const url = `${resolveAssetPath(path)}?v=${version}`;
  if (!clips.has(url)) {
    const res = await fetch(url, { signal: AbortSignal.timeout?.(10000) });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    clips.set(url, URL.createObjectURL(await res.blob()));
    if (clips.size > 60) {
      const [oldest, blob] = clips.entries().next().value;
      URL.revokeObjectURL(blob);
      clips.delete(oldest);
    }
  }
  return clips.get(url);
}

function silence() {
  clearTimeout(timer);
  if (audio) {
    audio.onended = audio.onerror = audio.onplaying = null;
    audio.pause();
    audio = null;
  }
  if (utterance) {
    utterance.onend = utterance.onerror = utterance.onstart = null;
    utterance = null;
    synth()?.cancel();
  }
}

function finished(t) {
  if (t !== token) return;
  if (state.loop && current.loopable) {
    set({ status: 'waiting' });
    timer = setTimeout(() => t === token && start(), LOOP_PAUSE_MS);
    return;
  }
  set({ status: 'idle' });
  current.onEnd?.();
}

/** Zet opnames op volgorde van voorkeur. Bij 'willekeurig' liever niet twee keer dezelfde stem na elkaar. */
function rank(recordings, previousVoice) {
  const wanted = current.voice ?? progress.get().settings.voice;
  if (!current.fixedVoice && wanted !== RANDOM && eligibleVoices(current, state.voices).some((v) => v.voiceId === wanted))
    return [...recordings].sort((a, b) => (b.voiceId === wanted) - (a.voiceId === wanted));
  const others = recordings.filter((r) => r.voiceId !== previousVoice);
  const first = randomOf(others.length ? others : recordings);
  return [first, ...recordings.filter((r) => r !== first)];
}

function isOtherVoice(voiceId) {
  const wanted = current.voice ?? progress.get().settings.voice;
  return !current.fixedVoice && wanted !== RANDOM && wanted !== voiceId && state.voices.some((v) => v.voiceId === wanted);
}

async function tryFile(recordings, t, previousVoice, unreachable = false) {
  if (t !== token) return undefined;
  if (!recordings.length) return speak(t, previousVoice, unreachable);
  const [recording, ...rest] = recordings;
  const { voiceId } = recording;
  let src;
  try {
    src = await loadClip(recording);
  } catch { // geen internet en nog niet eerder beluisterd: misschien is een andere stem er wel
    return tryFile(rest, t, previousVoice, true);
  }
  if (t !== token) return undefined;
  const a = element;
  audio = a;
  let failed = false;
  const next = () => {
    if (failed || t !== token) return;
    failed = true;
    tryFile(rest, t, previousVoice, unreachable); // bestand is er wel, maar is niet af te spelen
  };
  a.onerror = next;
  a.onplaying = () => t === token && set({ status: 'playing', source: 'file', notice: null, voiceId, otherVoice: isOtherVoice(voiceId) });
  a.onended = () => finished(t);
  a.src = src;
  a.defaultPlaybackRate = a.playbackRate = rate();
  a.play().catch((e) => {
    if (e.name === 'NotAllowedError') { if (t === token) set({ status: 'idle' }); } // browser eist eerst een klik
    else if (e.name !== 'AbortError') next();
  });
  return undefined;
}

function loadBrowserVoices() {
  const s = synth();
  const voices = s.getVoices();
  if (voices.length) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const done = () => { clearTimeout(limit); s.removeEventListener?.('voiceschanged', done); resolve(s.getVoices()); };
    const limit = setTimeout(done, 800);
    s.addEventListener?.('voiceschanged', done);
  });
}

/** Welk stemprofiel bootst de browser na? Volgt dezelfde keuze als bij echte opnames. */
function speechProfile(previousVoice) {
  const eligible = eligibleVoices(current, state.voices);
  const wanted = current.voice ?? progress.get().settings.voice;
  const chosen = eligible.find((v) => v.voiceId === wanted);
  if (chosen || eligible.length < 2) return chosen ?? eligible[0] ?? null;
  return randomOf(eligible.filter((v) => v.voiceId !== previousVoice));
}

async function speak(t, previousVoice, unreachable) {
  const s = synth();
  if (!s) {
    set({ status: 'idle', source: null, notice: 'silent', voiceId: null });
    return current.onEnd?.();
  }
  const browserVoices = await loadBrowserVoices();
  if (t !== token) return;
  const profile = speechProfile(previousVoice);
  const { voice, pitch } = browserVoice(profile, state.voices, browserVoices);
  const u = new SpeechSynthesisUtterance(current.es);
  u.lang = voice?.lang ?? 'es-ES';
  if (voice) u.voice = voice;
  u.rate = rate();
  u.pitch = pitch;
  // Sommige browsers melden het einde niet. Na ruime tijd gaan we er zelf van uit.
  const guard = () => { clearTimeout(timer); timer = setTimeout(() => finished(t), 5000 + (current.es.length * 180) / rate()); };
  const end = () => { if (t === token) { clearTimeout(timer); finished(t); } };
  u.onstart = guard;
  u.onend = end;
  u.onerror = end;
  utterance = u;
  guard();
  set({ status: 'playing', source: 'speech', voiceId: profile?.voiceId ?? null, otherVoice: false, notice: unreachable ? 'offline' : voice ? (current.audio ? 'missing' : null) : 'no-voice' });
  s.speak(u);
}

async function start() {
  silence();
  const t = ++token;
  const previousVoice = state.voiceId;
  set({ id: current.id, status: 'loading' });
  audioSession('playback');
  const recordings = await availableRecordings(current);
  if (t === token) tryFile(recordings.length ? rank(recordings, previousVoice) : [], t, previousVoice);
}

export const player = {
  /** Geef door welke stemmen er zijn (public/data/voices.json). */
  setVoices(voices) { set({ voices }); },
  /**
   * item: { id, es, audio, audioVariants, voiceId, speakerGender, fixedVoice }.
   * Opties: loopable (de herhaalknop doet mee), rate (wijkt af van de instelling),
   * voice (alleen voor deze keer) en onEnd (alleen als het geluid helemaal is afgespeeld).
   */
  play(item, { loopable = false, rate: ownRate, voice, onEnd } = {}) {
    microphone?.();
    current = { ...item, loopable, rate: ownRate, voice, onEnd };
    if (state.id !== item.id) set({ source: null, notice: null, otherVoice: false });
    start();
  },
  /**
   * Maakt de microfoon vrij: alle geluid stopt. `finish` wordt aangeroepen zodra er toch weer iets moet
   * klinken of een ander de microfoon wil. Geeft een functie terug om de microfoon weer in te leveren.
   */
  takeMicrophone(finish) {
    microphone?.();
    player.stop();
    audioSession('play-and-record');
    const mine = () => { microphone = null; finish(); };
    microphone = mine;
    return () => { if (microphone === mine) microphone = null; if (!microphone) audioSession('playback'); };
  },
  /** Kan dit in het Spaans klinken, met een opname of een Spaanse browserstem? Zo niet, dan wordt een luisteroefening een tekstoefening. */
  async canPlay(item) {
    if (!item) return false;
    try {
      if (await hasRecording(item)) return true;
      spanishVoice ||= !!synth() && loadBrowserVoices().then((all) => all.some((v) => /^es([-_]|$)/i.test(v.lang)));
      return await spanishVoice;
    } catch { return false; }
  },
  toggle(item, options) {
    if (state.id === item.id && state.status !== 'idle') {
      if (state.status === 'paused' && audio) { audio.play().catch(() => {}); return set({ status: 'playing' }); }
      if (state.status === 'playing' && state.source === 'file') { audio.pause(); return set({ status: 'paused' }); }
      return player.stop(); // browserstem kan niet betrouwbaar pauzeren: stoppen, en opnieuw beginnen bij Play
    }
    player.play(item, options);
  },
  stop() { token++; silence(); set({ status: 'idle' }); },
  setRate(value) {
    progress.set({ rate: value });
    if (current?.rate) return;
    if (audio) audio.defaultPlaybackRate = audio.playbackRate = value;
    else if (state.source === 'speech' && state.status === 'playing') start();
  },
  setLoop(loop) {
    set({ loop });
    if (!loop && state.status === 'waiting') player.stop();
  },
  reset() { player.stop(); set({ loop: false, id: null, source: null, notice: null, otherVoice: false }); },
};

export function useAudioPlayer() {
  return { ...useSyncExternalStore(subscribe, () => state), ...player };
}
