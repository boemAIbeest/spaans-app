import { Download, RefreshCw, Share, X } from 'lucide-react';
import TactileButton from '../ui/TactileButton.jsx';
import { usePwa } from '../../hooks/usePwa.js';

export const IosSteps = () => (
  <>Tik op <Share className="mx-0.5 inline size-4 align-[-2px]" aria-hidden /> <strong>Deel</strong> → <strong>Zet op beginscherm</strong> voor volledige app-modus en veilige opslag.</>
);

/** Meldingen onderaan: een nieuwe versie, of de uitnodiging om te installeren. Nooit tijdens een oefening. */
export default function AppNotices({ practising }) {
  const pwa = usePwa();
  if (practising) return null;
  const install = !pwa.installed && !pwa.dismissed && pwa.isTouch && (pwa.canPrompt || pwa.isIos);
  if (!pwa.updateReady && !install) return null;
  return (
    // Een nieuwe versie zweeft onderaan; de installatie-uitnodiging staat onder aan de pagina, zodat hij nooit een knop bedekt.
    <aside className={`enter z-20 mx-auto max-w-md rounded-3xl ${pwa.updateReady ? 'fixed inset-x-3 bottom-[calc(var(--nav)+0.75rem)]' : 'mx-3 mt-6 mb-[calc(var(--nav)+1rem)] sm:mx-auto'} border border-line bg-surface p-4 shadow-float`} aria-label={pwa.updateReady ? 'Nieuwe versie' : 'Installeren'}>
      {pwa.updateReady ? (
        <div className="flex items-center gap-3">
          <p className="flex-1 font-semibold">Er is een nieuwe versie.</p>
          <TactileButton className="btn-plain" onClick={pwa.update}><RefreshCw className="size-5" aria-hidden /> Vernieuwen</TactileButton>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <p className="font-bold">Installeer op je telefoon</p>
              <p className="mt-1 text-sm text-muted">{pwa.canPrompt ? 'Dan opent de app op volledig scherm, ook zonder internet.' : <IosSteps />}</p>
            </div>
            <TactileButton className="btn btn-icon -mt-2 -mr-2" aria-label="Verberg deze melding" onClick={pwa.dismiss}><X className="size-5" aria-hidden /></TactileButton>
          </div>
          {pwa.canPrompt && <TactileButton className="btn-plain mt-3 w-full" onClick={pwa.install}><Download className="size-5" aria-hidden /> Installeren</TactileButton>}
        </>
      )}
    </aside>
  );
}
