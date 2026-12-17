import { useSyncExternalStore } from 'react';
import { readDurable, readMirror, writeDurable, writeMirror } from '../utils/storageEngine.js';
import { migrateItems } from '../lib/migrate.js';
import { dayKey, flipRecord, gradeAttempt, isDue, isLearned, statusOf as itemStatus } from '../lib/srs.js';

export const KEY = 'spaans-leren:progress:v3';
export const OLD_KEY = 'spaans-leren:progress'; // alleen lezen: de voortgang van vóór de leermotor blijft hier als reserve staan
const APP = 'spaans-leren';
const VERSION = 3; // 1 = doosjes (status/box/due), 2 = SM-2, 3 = leermotor
export const TYPES = ['words', 'flashcards', 'sentences', 'dialogues'];
const DEFAULT_SETTINGS = { rate: 1, voice: 'random', direction: 'es-nl', autoplay: true, blind: false, sentenceView: 'focus', theme: 'system', newCards: 10, newSentences: 5 };

const empty = () => ({ app: APP, version: VERSION, items: {}, activity: {}, opened: [], last: null, settings: { ...DEFAULT_SETTINGS } });
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const limit = (x, fallback) => (Number.isInteger(x) && x >= 0 && x <= 100 ? x : fallback);
const moduleOf = (id) => id.split('-').slice(0, 2).join('-');

/**
 * Controleert, schoont en migreert opgeslagen of geïmporteerde data. Oudere voortgang wordt per item
 * omgezet. Gooit een fout als het geen back-up van deze app is.
 */
export function parseProgress(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!isObject(data) || data.app !== APP || !isObject(data.items)) throw new Error('Dit is geen back-up van deze app.');
  if (data.version > VERSION) throw new Error('Deze back-up komt uit een nieuwere versie van de app.');
  const items = migrateItems(data.items);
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
 * Voortgang zonder tijdstempel krijgt die hier.
 */
export function reconcile(current, stored, now = Date.now()) {
  if (!stored) return { state: current.state, savedAt: current.savedAt || now };
  if (current.touched) return { state: mergeProgress(current.state, stored.state), savedAt: now };
  const winner = !current.mirrored || stored.savedAt > current.savedAt ? stored : current;
  return { state: winner.state, savedAt: winner.savedAt || now };
}

/**
 * Neemt de voortgang uit de oude opslag over. `oldSavedAt` is de oude stand die al verwerkt is: zo telt hij
 * één keer mee, en nog eens als je tussendoor de vorige versie van de app gebruikte.
 * `fresh`: er is nog geen voortgang in het nieuwe formaat.
 */
export function absorbOld(current, old, fresh) {
  if (!old || old.savedAt <= current.oldSavedAt) return current;
  return {
    state: fresh ? old.state : mergeProgress(current.state, old.state),
    savedAt: Math.max(current.savedAt, old.savedAt),
    oldSavedAt: old.savedAt,
  };
}

/** Leest een opgeslagen stand. Onleesbare data wordt nooit stilzwijgend weggegooid, maar apart bewaard. */
function read(raw) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    return { state: parseProgress(data), savedAt: Number(data.savedAt) || 0, oldSavedAt: Number.isFinite(data.oldSavedAt) ? data.oldSavedAt : -1 };
  } catch {
    writeMirror(`${KEY}:beschadigd`, raw);
    return null;
  }
}

const inBrowser = typeof window !== 'undefined';
let mirrorText = inBrowser ? readMirror(KEY) : null; // wat dit tabblad het laatst in localStorage zag of schreef
const mirror = read(mirrorText);
const oldMirror = inBrowser ? read(readMirror(OLD_KEY)) : null;
let { state, savedAt, oldSavedAt } = absorbOld(mirror ?? { state: empty(), savedAt: 0, oldSavedAt: -1 }, oldMirror, !mirror);
let hydrated = false; // pas na het inlezen van IndexedDB mag daarheen geschreven worden
let touched = false; // is er al iets gewijzigd vóór het inlezen klaar was?
let saveFailed = false;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

function persist() {
  if (!inBrowser) return;
  const text = JSON.stringify({ ...state, savedAt, oldSavedAt });
  const mirrored = writeMirror(KEY, text);
  mirrorText = mirrored ? text : readMirror(KEY);
  if (!hydrated) { saveFailed = !mirrored; return; }
  writeDurable(KEY, text).then((durable) => {
    const failed = !mirrored && !durable;
    if (failed !== saveFailed) { saveFailed = failed; state = { ...state }; emit(); }
  });
}

/**
 * Heeft een ander tabblad intussen opgeslagen? Neem die stand dan eerst over, anders overschrijft een
 * oud tabblad nieuwe voortgang. Elke wijziging bouwt zo voort op de laatst opgeslagen stand.
 */
function adoptOthers() {
  if (!inBrowser) return false;
  const text = readMirror(KEY);
  if (!text || text === mirrorText) return false;
  mirrorText = text;
  const other = read(text);
  if (!other) return false;
  ({ state, savedAt, oldSavedAt } = other);
  return true;
}

/** change: krijgt de laatst opgeslagen stand en geeft de nieuwe terug. */
function commit(change) {
  adoptOthers();
  state = change(state);
  savedAt = Math.max(Date.now(), savedAt + 1);
  touched = true;
  persist();
  emit();
}

/**
 * Leest de hoofdopslag (IndexedDB) in en brengt beide kopieën gelijk. Staat daar alleen nog voortgang in het
 * oude formaat, dan is dit meteen de eenmalige omzetting.
 */
async function hydrate() {
  let stored = null;
  let old = null;
  try {
    stored = read(await readDurable(KEY));
    old = read(await readDurable(OLD_KEY));
  } catch { /* IndexedDB werkt hier niet: verder met de spiegel */ }
  adoptOthers();
  const before = state;
  ({ state, savedAt } = reconcile({ state, savedAt, touched, mirrored: !!mirror }, stored));
  if (stored && state !== before) oldSavedAt = touched ? Math.max(oldSavedAt, stored.oldSavedAt) : stored.oldSavedAt;
  const fresh = !mirror && !stored && !touched;
  for (const x of [oldMirror, old]) ({ state, savedAt, oldSavedAt } = absorbOld({ state, savedAt, oldSavedAt }, x, fresh));
  hydrated = true;
  if (mirror || stored || touched || oldSavedAt >= 0) persist();
  emit();
}

if (inBrowser) {
  // Een ander tabblad heeft iets opgeslagen.
  window.addEventListener('storage', (e) => {
    if (e.key === OLD_KEY) {
      const old = read(e.newValue); // een tabblad met de vorige versie van de app
      if (old) { ({ state, savedAt, oldSavedAt } = absorbOld({ state, savedAt, oldSavedAt }, old, false)); persist(); emit(); }
    }
    if (e.key === KEY && adoptOthers()) emit();
  });
  // Een bevroren tabblad mist die melding, dus kijk ook zodra het weer in beeld komt.
  const refresh = () => { if (adoptOthers()) emit(); };
  window.addEventListener('pageshow', refresh);
  globalThis.document?.addEventListener?.('visibilitychange', refresh);
}

function bumpActivity(activity, now) {
  const k = dayKey(now);
  return { ...activity, [k]: (activity[k] ?? 0) + 1 };
}

/** update: krijgt het laatst opgeslagen record van dit item en geeft het nieuwe terug. */
const store = (id, update) => {
  const now = Date.now();
  commit((s) => ({ ...s, items: { ...s.items, [id]: update(s.items[id], now) }, activity: bumpActivity(s.activity, now) }));
};

export const progress = {
  get: () => state,
  hydrate,
  saveFailed: () => saveFailed,
  /** Verwerkt een beurt uit de oefenspeler. Geeft { record, outcome, struggleStarted, struggleCleared, stageUp } terug. */
  attempt(id, attempt) {
    let result;
    store(id, (record, now) => (result = gradeAttempt(record, attempt, now)).record);
    return result;
  },
  /** Losse flipcard: 'Ik wist dit' (true) of 'Nog oefenen' (false). */
  flip(id, known) { store(id, (record, now) => flipRecord(record, known, now)); },
  /** Vrije oefening, zoals spreken en rollenspel: telt voor de activiteit, niet voor het schema. */
  practise() { commit((s) => ({ ...s, activity: bumpActivity(s.activity, Date.now()) })); },
  set(patch) { commit((s) => ({ ...s, settings: { ...s.settings, ...patch } })); },
  visit(slug, tab, moduleId) {
    if (state.last?.slug === slug && state.last?.tab === tab && state.opened.includes(moduleId)) return;
    commit((s) => ({ ...s, last: { slug, tab }, opened: [...new Set([...s.opened, moduleId])] }));
  },
  exportJson: () => JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2),
  replace(next) { commit(() => next); },
  /** Wist alle voortgang. Je instellingen blijven staan. */
  clear() { commit((s) => ({ ...empty(), settings: s.settings })); },
};

export const statusOf = (items, id) => itemStatus(items[id]);

/** De id's waar de voortgang van een onderdeel aan hangt. Bij dialogen is dat elke regel. */
export const trackedIds = (module, type) =>
  type === 'dialogues' ? (module.dialogues ?? []).flatMap((d) => d.lines.map((l) => l.lineId)) : module[type].map((x) => x.id);

const tally = (records) => ({
  learned: records.filter(isLearned).length,
  mastered: records.filter((x) => itemStatus(x) === 'mastered').length,
  struggles: records.filter((x) => itemStatus(x) === 'struggle').length,
});

/** learned = minstens één keer vlot goed, mastered = zelf kunnen typen, struggles = struikelblokken. */
export function moduleStats(module, items) {
  const byType = Object.fromEntries(TYPES.map((t) => {
    const ids = trackedIds(module, t);
    return [t, { ...tally(ids.map((id) => items[id])), total: ids.length }];
  }));
  const sum = (key) => TYPES.reduce((n, t) => n + byType[t][key], 0);
  return { ...byType, learned: sum('learned'), mastered: sum('mastered'), struggles: sum('struggles'), total: sum('total') };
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
    ...tally(list),
    due: list.filter((x) => isDue(x, now)).length,
    today: activity[dayKey(now)] ?? 0,
    streak,
  };
}

export function useProgress() {
  const snapshot = useSyncExternalStore(subscribe, progress.get, progress.get);
  return { ...snapshot, ...progress, state: snapshot };
}
