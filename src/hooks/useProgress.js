import { useSyncExternalStore } from 'react';
import { readDurable, readMirror, writeDurable, writeMirror } from '../utils/storageEngine.js';
import { dayKey, isDue, migrateItem, schedule, statusOf as itemStatus } from '../lib/srs.js';

const KEY = 'spaans-leren:progress';
const APP = 'spaans-leren';
const VERSION = 2; // 1 = doosjes (status/box/due), 2 = SM-2
export const TYPES = ['words', 'flashcards', 'sentences', 'dialogues'];
const DEFAULT_SETTINGS = { rate: 1, voice: 'random', direction: 'es-nl', autoplay: true, blind: false, sentenceView: 'focus', theme: 'system', newCards: 10, newSentences: 5 };

const empty = () => ({ app: APP, version: VERSION, items: {}, activity: {}, opened: [], last: null, settings: { ...DEFAULT_SETTINGS } });
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const limit = (x, fallback) => (Number.isInteger(x) && x >= 0 && x <= 100 ? x : fallback);
const moduleOf = (id) => id.split('-').slice(0, 2).join('-');

/**
 * Controleert, schoont en migreert opgeslagen of geïmporteerde data. Voortgang van vóór SM-2 wordt
 * per item omgezet. Gooit een fout als het geen back-up van deze app is.
 */
export function parseProgress(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!isObject(data) || data.app !== APP || !isObject(data.items)) throw new Error('Dit is geen back-up van deze app.');
  if (data.version > VERSION) throw new Error('Deze back-up komt uit een nieuwere versie van de app.');
  const items = {};
  for (const [id, x] of Object.entries(data.items)) {
    const item = migrateItem(x);
    if (item) items[id] = item;
  }
  const activity = Object.fromEntries(Object.entries(isObject(data.activity) ? data.activity : {}).filter(([, n]) => Number.isFinite(n)));
  const opened = [...new Set([...(Array.isArray(data.opened) ? data.opened.filter((x) => typeof x === 'string') : []), ...Object.keys(items).map(moduleOf)])];
  const settings = { ...DEFAULT_SETTINGS, ...(isObject(data.settings) ? data.settings : {}) };
  settings.newCards = limit(settings.newCards, DEFAULT_SETTINGS.newCards);
  settings.newSentences = limit(settings.newSentences, DEFAULT_SETTINGS.newSentences);
  return { ...empty(), items, activity, opened, last: isObject(data.last) ? data.last : null, settings };
}

/**
 * Voegt twee standen samen: per item telt het laatste oordeel. Alleen nodig als je al oefende
 * voordat de opslag was ingelezen; normaal wint gewoon de nieuwste stand.
 */
export function mergeProgress(newest, other) {
  const items = { ...other.items };
  for (const [id, x] of Object.entries(newest.items)) if (!items[id] || (x.lastReviewedDate ?? '') >= (items[id].lastReviewedDate ?? '')) items[id] = x;
  const activity = { ...other.activity };
  for (const [day, n] of Object.entries(newest.activity)) activity[day] = Math.max(n, activity[day] ?? 0);
  return { ...newest, items, activity, opened: [...new Set([...other.opened, ...newest.opened])], last: newest.last ?? other.last };
}

/**
 * Welke stand geldt na het inlezen van IndexedDB? Een lege start wint nooit van opgeslagen voortgang.
 * Voortgang uit een oudere versie heeft nog geen tijdstempel en krijgt die hier.
 */
export function reconcile(current, stored, now = Date.now()) {
  if (!stored) return { state: current.state, savedAt: current.savedAt || now };
  if (current.touched) return { state: mergeProgress(current.state, stored.state), savedAt: now };
  const winner = !current.mirrored || stored.savedAt > current.savedAt ? stored : current;
  return { state: winner.state, savedAt: winner.savedAt || now };
}

/** Leest een opgeslagen stand. Onleesbare data wordt nooit stilzwijgend weggegooid, maar apart bewaard. */
function read(raw) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const parsed = parseProgress(data);
    // Eenmalig: de oude voortgang bewaren zoals hij was, voordat het nieuwe formaat hem overschrijft.
    if ((data.version ?? 1) < VERSION && !readMirror(`${KEY}:v1`)) writeMirror(`${KEY}:v1`, raw);
    return { state: parsed, savedAt: Number(data.savedAt) || 0 };
  } catch {
    writeMirror(`${KEY}:beschadigd`, raw);
    return null;
  }
}

const inBrowser = typeof window !== 'undefined';
const mirror = inBrowser ? read(readMirror(KEY)) : null;
let state = mirror?.state ?? empty();
let savedAt = mirror?.savedAt ?? 0;
let hydrated = false; // pas na het inlezen van IndexedDB mag daarheen geschreven worden
let touched = false; // is er al iets gewijzigd vóór het inlezen klaar was?
let saveFailed = false;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

function persist() {
  if (!inBrowser) return;
  const text = JSON.stringify({ ...state, savedAt });
  const mirrored = writeMirror(KEY, text);
  if (!hydrated) { saveFailed = !mirrored; return; }
  writeDurable(KEY, text).then((durable) => {
    const failed = !mirrored && !durable;
    if (failed !== saveFailed) { saveFailed = failed; state = { ...state }; emit(); }
  });
}

function commit(next) {
  state = next;
  savedAt = Date.now();
  touched = true;
  persist();
  emit();
}

/**
 * Leest de hoofdopslag (IndexedDB) in en brengt beide kopieën gelijk. Staat daar nog niets,
 * dan is dit meteen de eenmalige migratie vanuit localStorage.
 */
async function hydrate() {
  let stored = null;
  try { stored = read(await readDurable(KEY)); } catch { /* IndexedDB werkt hier niet: verder met de spiegel */ }
  ({ state, savedAt } = reconcile({ state, savedAt, touched, mirrored: !!mirror }, stored));
  hydrated = true;
  if (mirror || stored || touched) persist();
  emit();
}

if (inBrowser) {
  // Een ander tabblad heeft iets opgeslagen.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const other = read(e.newValue);
    if (other) { ({ state, savedAt } = other); emit(); }
  });
}

function bumpActivity(now) {
  const k = dayKey(now);
  return { ...state.activity, [k]: (state.activity[k] ?? 0) + 1 };
}

const undo = new Map(); // vorige stand per item, om een klik in een lijst ongedaan te maken

export const progress = {
  get: () => state,
  hydrate,
  saveFailed: () => saveFailed,
  /** grade: 'again' | 'hard' | 'good' | 'easy' | 'seen' */
  grade(id, grade) {
    const now = Date.now();
    undo.delete(id);
    commit({ ...state, items: { ...state.items, [id]: schedule(state.items[id], grade, now) }, activity: bumpActivity(now) });
  },
  /** Knop 'Ken ik' / 'Moeilijk' in een lijst. Nogmaals klikken herstelt de stand van vóór de klik. */
  toggleStatus(id, status) {
    if (itemStatus(state.items[id]) !== status) {
      const previous = undo.has(id) ? undo.get(id) : state.items[id] ?? null;
      progress.grade(id, status === 'learned' ? 'good' : 'again');
      undo.set(id, previous);
      return undefined;
    }
    if (!undo.has(id)) return undefined; // ouder oordeel: het herhaalschema niet met één klik wissen
    const previous = undo.get(id);
    undo.delete(id);
    const { [id]: _current, ...items } = state.items;
    return commit({ ...state, items: previous ? { ...items, [id]: previous } : items });
  },
  set(patch) { commit({ ...state, settings: { ...state.settings, ...patch } }); },
  visit(slug, tab, moduleId) {
    if (state.last?.slug === slug && state.last?.tab === tab && state.opened.includes(moduleId)) return;
    commit({ ...state, last: { slug, tab }, opened: [...new Set([...state.opened, moduleId])] });
  },
  exportJson: () => JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2),
  replace(next) { commit(next); },
};

export const statusOf = (items, id) => itemStatus(items[id]);

/** De id's waar de voortgang van een onderdeel aan hangt. Bij dialogen is dat elke regel. */
export const trackedIds = (module, type) =>
  type === 'dialogues' ? (module.dialogues ?? []).flatMap((d) => d.lines.map((l) => l.lineId)) : module[type].map((x) => x.id);

export function moduleStats(module, items) {
  const out = { learned: 0, total: 0 };
  for (const t of TYPES) {
    const ids = trackedIds(module, t);
    const learned = ids.filter((id) => statusOf(items, id) === 'learned').length;
    out[t] = { learned, total: ids.length };
    out.learned += learned;
    out.total += ids.length;
  }
  return out;
}

export function globalStats({ items, activity }, now = Date.now()) {
  const list = Object.values(items);
  let streak = 0;
  // Vandaag nog niet geoefend? Dan blijft de reeks van gisteren gewoon staan.
  for (let i = activity[dayKey(now)] ? 0 : 1; ; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    if (!activity[dayKey(d)]) break;
    streak++;
  }
  return {
    learned: list.filter((x) => itemStatus(x) === 'learned').length,
    difficult: list.filter((x) => itemStatus(x) === 'difficult').length,
    due: list.filter((x) => isDue(x, now)).length,
    today: activity[dayKey(now)] ?? 0,
    streak,
  };
}

export function useProgress() {
  const snapshot = useSyncExternalStore(subscribe, progress.get, progress.get);
  return { ...snapshot, ...progress, state: snapshot };
}
