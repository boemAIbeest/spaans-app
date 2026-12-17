import { useAudioPlayer } from '../../hooks/useAudioPlayer.js';

const HEIGHTS = [0.45, 0.75, 1, 0.65, 0.9, 0.55, 0.8, 0.5, 0.35];
const SPEEDS = [0.9, 0.7, 1.05, 0.8, 0.95, 0.75, 1.1, 0.85, 1];

/** Rustige golfvorm: beweegt zolang er gesproken wordt en valt terug tot puntjes bij stilte. */
export default function AudioWaveform({ active, bars = 7, className = 'h-8 text-brand' }) {
  return (
    <span className={`wave inline-flex items-center gap-1 ${className}`} data-on={!!active} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} className="block w-1 rounded-full bg-current" style={{ height: `${HEIGHTS[i % 9] * 100}%`, animationDuration: `${SPEEDS[i % 9]}s`, animationDelay: `${i * -0.17}s` }} />
      ))}
    </span>
  );
}

/** Golfvorm die meeluistert met één zin of regel (op id). */
export function ItemWaveform({ id, ...props }) {
  const audio = useAudioPlayer();
  return <AudioWaveform active={audio.id === id && audio.status === 'playing'} {...props} />;
}
