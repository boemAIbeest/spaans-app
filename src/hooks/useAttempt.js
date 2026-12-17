import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudioPlayer } from './useAudioPlayer.js';

const MAX_MS = 25000;

/**
 * Meet één beurt. De klok loopt alleen als jij aan zet bent: niet terwijl de audio klinkt (of nog moet komen)
 * en niet als de app op de achtergrond staat. Geef per beurt een nieuwe `key` aan het onderdeel dat dit gebruikt.
 */
export function useAttempt(exercise, { redemption = false, micro = false } = {}) {
  const audio = useAudioPlayer();
  const mine = !!exercise.audio && audio.id === exercise.audio.id;
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  const [heard, setHeard] = useState(!exercise.audioFirst);
  const [stopped, setStopped] = useState(false);
  const clock = useRef({ total: 0, since: null });
  const counts = useRef({ hintsUsed: 0, slowAudioReplays: 0, wrongAttemptsInTurn: 0 });

  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => { if (mine && audio.status === 'playing') setHeard(true); }, [mine, audio.status]);

  const running = visible && heard && !stopped && !(mine && ['loading', 'playing'].includes(audio.status));
  useEffect(() => {
    if (!running) return undefined;
    const c = clock.current;
    c.since = performance.now();
    return () => { if (c.since !== null) c.total += performance.now() - c.since; c.since = null; };
  }, [running]);

  const stop = useCallback(() => {
    const c = clock.current;
    if (c.since !== null) c.total += performance.now() - c.since;
    c.since = null;
    setStopped(true);
  }, []);

  return {
    hint: () => { counts.current.hintsUsed += 1; },
    slow: () => { counts.current.slowAudioReplays += 1; },
    /** Een misser in deze beurt. De antwoordtijd is die tot je eerste antwoord. */
    miss: () => { counts.current.wrongAttemptsInTurn += 1; stop(); },
    /** Sluit de beurt af en geeft de poging voor progress.attempt. */
    finish: (isCorrect) => {
      stop();
      return {
        isCorrect, ...counts.current, responseTimeMs: Math.round(Math.min(MAX_MS, clock.current.total)),
        length: exercise.length, tier: exercise.tier, mode: exercise.mode, redemption, micro,
      };
    },
  };
}
