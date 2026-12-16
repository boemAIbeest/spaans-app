import { useEffect, useState } from 'react';
import { resolveAssetPath } from '../utils/paths.js';

// Nieuwe niveaus: zet available op true zodra public/data/<id>/index.json bestaat.
export const LEVELS = [
  { id: 'beginner', label: 'Beginner', available: true },
  { id: 'gevorderd', label: 'Gevorderd', available: false },
  { id: 'expert', label: 'Expert', available: false },
];

const cache = new Map();

async function fetchJson(path) {
  const res = await fetch(resolveAssetPath(path), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} niet gevonden (${res.status}).`);
  try {
    return JSON.parse(await res.text());
  } catch {
    throw new Error(`${path} ontbreekt of bevat een JSON-fout.`);
  }
}

function cached(path, check) {
  if (!cache.has(path)) {
    const promise = fetchJson(path).then((data) => { check(data, path); return data; });
    promise.catch(() => cache.delete(path)); // na een fout mag een nieuwe poging
    cache.set(path, promise);
  }
  return cache.get(path);
}

export const loadIndex = (level) =>
  cached(`/data/${level}/index.json`, (d, p) => { if (!Array.isArray(d)) throw new Error(`${p} moet een lijst zijn.`); })
    .then((list) => [...list].sort((a, b) => a.order - b.order));

export const loadModule = (file) =>
  cached(file, (d, p) => {
    for (const k of ['words', 'flashcards', 'sentences']) if (!Array.isArray(d[k])) throw new Error(`${p} mist de lijst "${k}".`);
    d.dialogues ??= []; // modules van vóór de dialogen blijven werken
  });

/** Stemprofielen. Ontbreekt het bestand, dan werkt de app door met alleen de standaardopnames. */
export const loadVoices = () =>
  cached('/data/voices.json', (d, p) => { if (!Array.isArray(d) || d.some((v) => !v.voiceId || !v.name)) throw new Error(`${p} moet een lijst met stemmen zijn.`); });

/** Laadt alle modules. Eén kapot bestand houdt de rest niet tegen. */
export const loadAllModules = async (index) => {
  const results = await Promise.allSettled(index.map((m) => loadModule(m.file)));
  return Object.fromEntries(index.map((m, i) => [m.moduleId, results[i].status === 'fulfilled' ? results[i].value : { error: results[i].reason.message }]));
};

export function useLoad(loader, key) {
  const [result, setResult] = useState({ key: null, data: null, error: null });
  useEffect(() => {
    let active = true;
    if (key == null) return undefined;
    loader().then(
      (data) => active && setResult({ key, data, error: null }),
      (e) => active && setResult({ key, data: null, error: e.message }),
    );
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result.key === key ? result : { data: null, error: null };
}
