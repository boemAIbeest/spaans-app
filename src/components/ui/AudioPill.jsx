import { Turtle, Volume2 } from 'lucide-react';
import AudioWaveform from './AudioWaveform.jsx';
import TactileButton from './TactileButton.jsx';
import { Key, RATE_LABEL, VoiceNotice } from '../ui.jsx';
import { nextRate, player, SLOW_RATE, useAudioPlayer } from '../../hooks/useAudioPlayer.js';
import { useProgress } from '../../hooks/useProgress.js';

const round = 'grid size-12 shrink-0 place-items-center rounded-full transition-colors hover:bg-sunken';

/**
 * Speler voor één zin: opnieuw horen met golfvorm, de snelheid, en de schildpad voor één keer langzaam.
 * Eronder staat welke stem je hoort. `onSlow` is er voor oefeningen die bijhouden of je langzaam luisterde.
 */
export default function AudioPill({ item, large = false, hint = 'Spatie', onPlay = () => player.play(item), onSlow = () => player.play(item, { rate: SLOW_RATE }), className = '' }) {
  const audio = useAudioPlayer();
  const { rate } = useProgress().settings;
  const mine = audio.id === item.id;
  const next = nextRate(rate);
  return (
    <div className={className}>
      <div role="group" aria-label="Luisteren" className={`flex w-full items-center rounded-full border border-line bg-surface p-1 ${large ? 'max-w-md' : 'max-w-sm'}`}>
        <TactileButton className="group flex min-w-0 flex-1 items-center gap-3 rounded-full pr-2 text-left" aria-label="Opnieuw horen" onClick={onPlay}>
          <span className={`grid shrink-0 place-items-center rounded-full bg-brand-soft text-brand ${large ? 'size-14' : 'size-12'} ${mine && audio.status === 'loading' ? 'animate-pulse' : ''}`}><Volume2 className={large ? 'size-6' : 'size-5'} aria-hidden /></span>
          <AudioWaveform active={mine && audio.status === 'playing'} bars={large ? 18 : 14} className={`min-w-0 flex-1 overflow-hidden text-mark ${large ? 'h-8' : 'h-6'}`} />
          {hint && <Key>{hint}</Key>}
        </TactileButton>
        <TactileButton className={`${round} w-14 font-mono text-sm font-medium tabular-nums`} aria-label={`Snelheid ${RATE_LABEL(rate)}, wissel naar ${RATE_LABEL(next)}`} title="Snelheid wisselen" onClick={() => audio.setRate(next)}>{RATE_LABEL(rate)}</TactileButton>
        <TactileButton className={round} aria-label="Langzaam opnieuw horen" title="Langzaam (Shift + Spatie)" onClick={onSlow}><Turtle className="size-5" aria-hidden /></TactileButton>
      </div>
      <VoiceNotice ids={[item.id]} className="mt-1 px-2 text-left text-xs" />
    </div>
  );
}
