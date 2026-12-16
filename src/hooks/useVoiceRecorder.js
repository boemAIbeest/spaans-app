import { useCallback, useEffect, useRef, useState } from 'react';
import { player } from './useAudioPlayer.js';

const MAX_SECONDS = 60;

const ERRORS = {
  NotAllowedError: 'De browser mag je microfoon niet gebruiken. Zet de microfoon aan bij de instellingen van deze site of app.',
  NotFoundError: 'Geen microfoon gevonden.',
  NotReadableError: 'Je microfoon is in gebruik door een ander programma.',
};

/** iPhones nemen op als mp4, Android en computers als webm. Alles wat hier staat kan het eigen toestel ook afspelen. */
export function recordingType(isSupported, vendor = '') {
  const mp4 = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4'];
  const webm = ['audio/webm;codecs=opus', 'audio/webm'];
  return (/apple/i.test(vendor) ? [...mp4, ...webm] : [...webm, ...mp4]).find(isSupported);
}

/**
 * Neemt je eigen uitspraak op met MediaRecorder. De opname blijft in het geheugen van dit tabblad:
 * hij wordt nergens opgeslagen of verstuurd en verdwijnt bij clear() of als je het scherm verlaat.
 *
 * status: idle | requesting | recording | ready
 */
export function useVoiceRecorder() {
  const [state, setState] = useState({ status: 'idle', url: null, error: null, seconds: 0, playing: false });
  const ref = useRef({ session: 0, recorder: null, stream: null, url: null, audio: null, timer: null, release: null });
  const patch = useCallback((p) => setState((s) => ({ ...s, ...p })), []);

  const supported = typeof window !== 'undefined' && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;

  const stopPlayback = useCallback(() => {
    const r = ref.current;
    if (r.audio) { r.audio.onended = null; r.audio.pause(); r.audio = null; }
    patch({ playing: false });
  }, [patch]);

  /** Maakt microfoon, timer en lopende opname los, zonder nog een resultaat af te wachten. */
  const release = useCallback(() => {
    const r = ref.current;
    r.session++;
    clearInterval(r.timer);
    if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop();
    r.stream?.getTracks().forEach((t) => t.stop());
    r.recorder = r.stream = null;
    r.release?.();
    r.release = null;
  }, []);

  const clear = useCallback(() => {
    release();
    stopPlayback();
    if (ref.current.url) URL.revokeObjectURL(ref.current.url);
    ref.current.url = null;
    patch({ status: 'idle', url: null, error: null, seconds: 0 });
  }, [release, stopPlayback, patch]);

  const start = useCallback(async () => {
    if (!supported) return patch({ error: 'Deze browser kan geen geluid opnemen. Je kunt wel typen.' });
    clear();
    const r = ref.current;
    const session = ++r.session;
    // De voice-over stopt. Moet er toch weer geluid klinken, dan wordt de opname netjes afgerond.
    r.release = player.takeMicrophone(() => {
      if (!r.recorder) clear(); // nog geen toestemming gekregen
      else if (r.recorder.state === 'recording') r.recorder.stop();
    });
    patch({ status: 'requesting' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== r.session) return stream.getTracks().forEach((t) => t.stop());
      const mimeType = recordingType((t) => MediaRecorder.isTypeSupported?.(t), navigator.vendor);
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (session !== r.session) return;
        clearInterval(r.timer);
        r.recorder = r.stream = null;
        r.release?.();
        r.release = null;
        if (!chunks.length) return patch({ status: 'idle', error: 'Er is niets opgenomen. Probeer het nog eens.' });
        r.url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || mimeType || chunks[0].type }));
        patch({ status: 'ready', url: r.url });
      };
      r.stream = stream;
      r.recorder = recorder;
      recorder.start();
      const began = Date.now();
      r.timer = setInterval(() => {
        const seconds = Math.floor((Date.now() - began) / 1000);
        patch({ seconds });
        if (seconds >= MAX_SECONDS && recorder.state === 'recording') recorder.stop();
      }, 250);
      patch({ status: 'recording', seconds: 0 });
    } catch (e) {
      if (session !== r.session) return;
      release();
      patch({ status: 'idle', error: ERRORS[e.name] ?? 'De opname is niet gelukt.' });
    }
  }, [supported, clear, patch, release]);

  const stop = useCallback(() => { if (ref.current.recorder?.state === 'recording') ref.current.recorder.stop(); }, []);

  /** Speelt je opname af; onEnd wordt alleen aangeroepen als hij helemaal is afgespeeld. */
  const play = useCallback((onEnd) => {
    const r = ref.current;
    if (!r.url) return;
    stopPlayback();
    player.stop();
    const audio = new Audio(r.url);
    r.audio = audio;
    audio.onended = () => { r.audio = null; patch({ playing: false }); if (typeof onEnd === 'function') onEnd(); };
    audio.play().then(() => patch({ playing: true }), () => patch({ playing: false }));
  }, [patch, stopPlayback]);

  useEffect(() => () => {
    release();
    ref.current.audio?.pause();
    if (ref.current.url) URL.revokeObjectURL(ref.current.url);
    ref.current.url = null;
  }, [release]);

  return { ...state, supported, maxSeconds: MAX_SECONDS, start, stop, play, stopPlayback, clear };
}
