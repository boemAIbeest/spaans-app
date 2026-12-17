import { Check, X } from 'lucide-react';
import TactileButton from './TactileButton.jsx';
import { Key } from '../ui.jsx';

/** Antwoorden om uit te kiezen. options: [{ id, text, lang }]. Geef `correctId` pas mee na het controleren. */
export default function OptionGrid({ options, selectedId = null, correctId = null, onSelect, disabled = false }) {
  const short = options.every((o) => o.text.length <= 12);
  return (
    <div role="group" aria-label="Antwoorden" className={`grid gap-3 ${short ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
      {options.map((o, i) => {
        const selected = o.id === selectedId;
        const right = correctId !== null && o.id === correctId;
        const wrong = correctId !== null && selected && !right;
        const style = right ? 'border-good bg-good-soft text-good ring-1 ring-good' : wrong ? 'border-bad bg-bad-soft text-bad ring-1 ring-bad'
          : correctId !== null ? 'border-line text-muted' : selected ? 'border-brand bg-brand-soft text-brand ring-1 ring-brand' : disabled ? '' : 'hover:border-ink';
        return (
          <TactileButton key={o.id} lang={o.lang} aria-pressed={selected} disabled={disabled} onClick={() => onSelect(o.id)}
            className={`option flex min-h-14 items-center gap-3 px-4 py-3 text-lg font-semibold disabled:cursor-default ${style}`}>
            <Key>{i + 1}</Key>
            <span className="min-w-0 flex-1 break-words">{o.text}{right && <span lang="nl" className="sr-only"> (goede antwoord)</span>}{wrong && <span lang="nl" className="sr-only"> (jouw antwoord, niet goed)</span>}</span>
            {right && <Check className="size-5 shrink-0" aria-hidden />}{wrong && <X className="size-5 shrink-0" aria-hidden />}
          </TactileButton>
        );
      })}
    </div>
  );
}
