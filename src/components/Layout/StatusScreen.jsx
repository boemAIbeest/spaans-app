import { useEffect, useState } from 'react';
import { CheckCircle2, Download, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import Heatmap from '../Hub/Heatmap.jsx';
import { IosSteps } from './AppNotices.jsx';
import TactileButton from '../ui/TactileButton.jsx';
import { globalStats, parseProgress, progress, useProgress } from '../../hooks/useProgress.js';
import { usePwa } from '../../hooks/usePwa.js';
import { dayKey } from '../../lib/srs.js';
import { backupStatus } from '../../lib/stats.js';
import { requestPersistence, storageStatus } from '../../utils/storageEngine.js';

const size = (bytes) => {
  const [n, unit] = bytes < 1e6 ? [bytes / 1e3, 'kB'] : bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${n.toLocaleString('nl-NL', { maximumFractionDigits: n < 10 ? 1 : 0 })} ${unit}`;
};

function Storage() {
  const [status, setStatus] = useState(null);
  const [refused, setRefused] = useState(false);
  const refresh = () => storageStatus().then(setStatus);
  useEffect(() => { refresh(); }, []);
  if (!status) return null;
  const ask = async () => { setRefused(!(await requestPersistence())); refresh(); };
  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="opslag-title">
      <h2 id="opslag-title" className="text-xl font-semibold">Opslag</h2>
      <p className={`mt-4 flex items-center gap-2 rounded-2xl p-3 font-semibold ${status.persisted ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`} role="status">
        {status.persisted ? <ShieldCheck className="size-5 shrink-0" aria-hidden /> : <TriangleAlert className="size-5 shrink-0" aria-hidden />}
        {status.persisted ? 'Permanente opslag actief' : 'Standaard browser-opslag'}
      </p>
      <p className="mt-3 text-muted">
        {status.persisted ? 'Je apparaat ruimt je voortgang niet automatisch op.' : 'Je voortgang is opgeslagen, maar de browser mag hem opruimen als je de app lang niet gebruikt. Installeer de app en maak af en toe een back-up.'}
      </p>
      {!status.persisted && <TactileButton className="btn-plain mt-3" onClick={ask}>Vraag permanente opslag aan</TactileButton>}
      {refused && !status.persisted && <p className="mt-2 text-sm text-muted" role="status">De browser geeft nog geen toestemming. Vaak lukt het wel nadat je de app hebt geïnstalleerd.</p>}
      <dl className="mt-4 space-y-2 border-t border-line pt-4">
        {status.usage !== null && <div className="flex justify-between gap-4"><dt className="text-muted">Gebruikte ruimte</dt><dd className="font-semibold tabular-nums">{size(status.usage)}{status.quota ? ` van ${size(status.quota)}` : ''}</dd></div>}
        <div className="flex justify-between gap-4"><dt className="text-muted">Opslag</dt><dd className="text-right font-semibold">{status.durable ? 'In je browser, met een reservekopie' : 'In je browser, zonder reservekopie'}</dd></div>
      </dl>
    </section>
  );
}

function Backup() {
  const { state } = useProgress();
  const { isTouch } = usePwa();
  const [pending, setPending] = useState(null);
  const [message, setMessage] = useState(null);
  const last = backupStatus(state.settings.lastBackupAt, true, Date.now());

  const download = async () => {
    const file = new File([progress.exportJson()], `spaans-backup-${dayKey(Date.now())}.json`, { type: 'application/json' });
    // Op de telefoon het deelmenu: zo kies je zelf Bestanden, Drive of mail.
    if (isTouch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Back-up Spaans' });
        progress.set({ lastBackupAt: new Date().toISOString() });
        return setMessage({ text: 'Back-up gedeeld.' });
      } catch (e) {
        if (e.name === 'AbortError') return undefined; // zelf geannuleerd
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    progress.set({ lastBackupAt: new Date().toISOString() });
    return setMessage({ text: 'Back-up gedownload.' });
  };

  const choose = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null);
    setPending(null);
    try {
      const backup = parseProgress(await file.text());
      if (Object.keys(backup.items).length) setPending(backup);
      else setMessage({ error: true, text: 'Deze back-up bevat geen voortgang. Er is niets veranderd.' });
    } catch (err) {
      setMessage({ error: true, text: err instanceof SyntaxError ? 'Dit bestand is geen back-up van deze app.' : /back-up/.test(err.message) ? err.message : 'Terugzetten is niet gelukt. Probeer een ander bestand.' });
    }
  };

  const restore = () => {
    progress.replace(pending);
    setPending(null);
    setMessage({ text: 'Je voortgang is teruggezet.' });
  };

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="backup-title">
      <h2 id="backup-title" className="text-xl font-semibold">Back-up</h2>
      <p className="mt-2 text-muted">Je voortgang staat alleen op dit apparaat. Met een back-up zet je hem over naar een andere telefoon of browser.</p>
      <p className={`mt-2 font-semibold ${last.warn ? 'text-warn' : 'text-good'}`}>{last.days === null ? 'Je hebt nog geen back-up gemaakt.' : `Laatste ${last.text.toLowerCase()}.`}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <TactileButton className={pending ? 'btn-plain' : 'btn-primary'} onClick={download}><Download className="size-5 shrink-0" aria-hidden /> Download je back-up</TactileButton>
        <label className="btn-plain cursor-pointer focus-within:outline-3 focus-within:outline-accent">
          <Upload className="size-5 shrink-0" aria-hidden /> Zet een back-up terug
          <input type="file" accept="application/json,.json" className="sr-only" onChange={choose} />
        </label>
      </div>
      {pending && (
        <div className="mt-4 rounded-2xl border border-warn bg-warn-soft p-4 text-ink">
          <p>De back-up bevat {globalStats(pending).learned} geleerde woorden en zinnen. Nu heb je er {globalStats(state).learned}. Terugzetten vervangt je huidige voortgang.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <TactileButton className="btn-primary" onClick={restore}>Ja, zet terug</TactileButton>
            <TactileButton className="btn-plain text-ink" onClick={() => setPending(null)}>Annuleren</TactileButton>
          </div>
        </div>
      )}
      <p role="status" className={`mt-3 empty:hidden ${message?.error ? 'text-bad' : 'text-good'}`}>{message?.text}</p>
    </section>
  );
}

function AppStatus() {
  const pwa = usePwa();
  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="app-title">
      <h2 id="app-title" className="text-xl font-semibold">App</h2>
      <ul className="mt-4 space-y-3">
        <li className="flex items-start gap-2">
          <CheckCircle2 className={`mt-0.5 size-5 shrink-0 ${pwa.installed ? 'text-good' : 'text-muted'}`} aria-hidden />
          <span>{pwa.installed ? 'Geïnstalleerd op je beginscherm' : pwa.isIos ? <IosSteps /> : 'Nog niet geïnstalleerd'}</span>
        </li>
        <li className="flex items-start gap-2">
          <CheckCircle2 className={`mt-0.5 size-5 shrink-0 ${pwa.offlineReady ? 'text-good' : 'text-muted'}`} aria-hidden />
          <span>{pwa.offlineReady ? 'Werkt zonder internet. Stemmen hoor je offline als je ze al eens hebt beluisterd.' : 'Nog niet klaar voor gebruik zonder internet'}</span>
        </li>
      </ul>
      {pwa.isIos && !pwa.installed && <p className="mt-3 rounded-2xl bg-sunken p-3 text-sm">Let op: op een iPhone heeft de app op je beginscherm een eigen opslag. Heb je hier in Safari al geoefend, maak dan eerst een back-up en zet die in de app terug.</p>}
      {pwa.canPrompt && <TactileButton className="btn-plain mt-4" onClick={pwa.install}><Download className="size-5" aria-hidden /> Installeren</TactileButton>}
    </section>
  );
}

export default function StatusScreen() {
  const { state } = useProgress();
  const stats = globalStats(state);
  return (
    <>
      <h1 className="text-3xl font-semibold sm:text-4xl">Voortgang</h1>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        {[['Geleerd', stats.learned, 'bg-mark'], ['Beheerst', stats.mastered, 'bg-good'], ['Struikelblokken', stats.struggles, 'bg-warn'], ['Nu herhalen', stats.due, 'bg-accent']].map(([name, n, dot]) => (
          <div key={name} className="panel flex flex-col-reverse px-2 py-4"><dt className="flex items-center justify-center gap-2 text-sm text-muted"><span className={`size-2 rounded-full ${dot}`} aria-hidden />{name}</dt><dd className="font-mono text-3xl font-semibold tabular-nums">{n}</dd></div>
        ))}
      </dl>
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
        <Heatmap />
        <Storage />
        <Backup />
        <AppStatus />
      </div>
    </>
  );
}
