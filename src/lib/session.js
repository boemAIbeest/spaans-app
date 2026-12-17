import { dayKey, isDue, presentStage, statusOf } from './srs.js';
import { shuffle } from './text.js';
import { lineAudio, toAudio } from './exercises.js';

// Stelt oefensessies samen en houdt de wachtrij bij. Puur, getest in tests/session.test.js.

export { lineAudio, toAudio };

export const MAX_DUE = 40;
export const MAX_STRUGGLE = 10;
const SECONDS = [12, 18, 18, 28, 32]; // geschatte tijd per oefening, per niveau

/** Een losse flipcard, met Spaans en Nederlands op vaste plekken. */
export function toCard(item, type) {
  const es = type === 'flashcards' ? item.frontEs : item.es;
  return {
    ...toAudio(item, es),
    nl: type === 'flashcards' ? item.backNl : item.nl,
    hint: type === 'flashcards' ? item.hint : item.pos,
    explanation: type === 'flashcards' ? item.explanation : item.note,
  };
}

/** Alle oefenbare onderdelen van een module, als taken. */
export function tasksOf(m) {
  const { moduleId } = m;
  const make = (source) => (raw) => ({ id: raw.id, moduleId, source, raw });
  return {
    words: m.words.map(make('word')),
    cards: m.flashcards.map(make('flashcard')),
    sentences: m.sentences.map(make('sentence')),
    lines: (m.dialogues ?? []).flatMap((d) => d.lines.map((line, i) => ({ id: line.lineId, moduleId, source: 'line', raw: line, dialogue: d, previous: d.lines[i - 1] ?? null }))),
  };
}
const flat = (t) => [...t.words, ...t.cards, ...t.sentences, ...t.lines];

const alternate = (a, b) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean);

/** Pakt om de beurt één item uit elke lijst, tot het maximum. */
function roundRobin(lists, max, skip = () => false) {
  const queues = lists.map((l) => [...l]);
  const out = [];
  while (out.length < max && queues.some((q) => q.length)) {
    for (const q of queues) {
      let task = q.shift();
      while (task && skip(task, out)) task = q.shift();
      if (task && out.length < max) out.push(task);
    }
  }
  return out;
}

/** Wisselt leervormen én modules af. */
export function interleave(tasks) {
  const left = [...tasks];
  const out = [];
  while (left.length) {
    const last = out.at(-1);
    const size = (source) => left.filter((t) => t.source === source).length;
    const sources = [...new Set(left.map((t) => t.source))].sort((a, b) => (a === last?.source) - (b === last?.source) || size(b) - size(a));
    const bucket = left.filter((t) => t.source === sources[0]);
    const next = bucket.slice(0, 6).find((t) => t.moduleId !== last?.moduleId) ?? bucket[0];
    left.splice(left.indexOf(next), 1);
    out.push(next);
  }
  return out;
}

const groupOf = (id) => (/-[wc]-\d+$/.test(id) ? 'cards' : 'sentences');

/** Hoeveel nieuwe items er vandaag al bij kwamen, per groep van de daglimiet. */
export function introducedToday(items, now) {
  const today = dayKey(now);
  const out = { cards: 0, sentences: 0 };
  for (const [id, x] of Object.entries(items)) if (x.firstSeenDate && dayKey(x.firstSeenDate) === today) out[groupOf(id)]++;
  return out;
}

/** Geschatte duur in hele minuten; 0 als er niets te doen is. */
export const estimateMinutes = (tasks, items) =>
  (tasks.length ? Math.max(1, Math.round(tasks.reduce((s, t) => s + SECONDS[presentStage(items[t.id])], 0) / 60)) : 0);

const moduleOf = (id) => id.split('-').slice(0, 2).join('-');

/**
 * Dagelijkse training: wat vandaag terugkomt (hoogstens 40), plus nieuwe items tot de daglimiet.
 * `opened`: modules die je al hebt geopend. Zonder geopende module begin je bij de eerste.
 * Een fout van vandaag die nog openstaat komt als eerste en telt als herkansing.
 */
export function buildDailySession(modules, items, settings, now, opened = []) {
  const all = modules.map((m) => ({ moduleId: m.moduleId, ...tasksOf(m) }));
  const waiting = all.flatMap(flat).filter((t) => isDue(items[t.id], now))
    .map((t) => (items[t.id].redo && dayKey(items[t.id].lastReviewedDate) === dayKey(now) ? { ...t, redemption: true } : t))
    .sort((a, b) => !!b.redemption - !!a.redemption || Date.parse(items[a.id].nextReviewDate) - Date.parse(items[b.id].nextReviewDate));
  const due = waiting.slice(0, MAX_DUE);

  const started = new Set([...opened, ...Object.keys(items).map(moduleOf)]);
  const active = all.filter((t) => started.has(t.moduleId));
  const source = active.length ? active : all.slice(0, 1);
  const fresh = (list) => list.filter((t) => !items[t.id]);
  const introduced = introducedToday(items, now);

  // Een woord en de flipcard over datzelfde woord komen niet op dezelfde dag nieuw binnen.
  const sibling = (t, out) => out.some((o) => o.raw.linkedWordId === t.id || (t.raw.linkedWordId && t.raw.linkedWordId === o.id));
  const newCards = roundRobin(source.map((t) => alternate(fresh(t.cards), fresh(t.words))), Math.max(0, settings.newCards - introduced.cards), sibling);
  const newSentences = roundRobin(source.map((t) => alternate(fresh(t.sentences), fresh(t.lines))), Math.max(0, settings.newSentences - introduced.sentences));

  const tasks = interleave([...due, ...newCards, ...newSentences]);
  return {
    tasks,
    dueCount: due.length,
    dueLeft: waiting.length - due.length,
    newCount: newCards.length + newSentences.length,
    estimatedMinutes: estimateMinutes(tasks, items),
    introduced: introduced.cards + introduced.sentences,
    limit: settings.newCards + settings.newSentences,
  };
}

/** Korte training met alleen struikelblokken, de lastigste eerst. `total` is het aantal struikelblokken. */
export function buildStruggleSession(modules, items, now) {
  const all = modules.flatMap((m) => flat(tasksOf(m))).filter((t) => items[t.id]?.isStruggle)
    .sort((a, b) => items[b.id].consecutiveErrors - items[a.id].consecutiveErrors || items[b.id].difficulty - items[a.id].difficulty);
  const open = (x) => x.redo && dayKey(x.lastReviewedDate) === dayKey(now);
  const tasks = interleave(all.slice(0, MAX_STRUGGLE).map((t) => ({ ...t, micro: true, redemption: open(items[t.id]) })));
  return { tasks, total: all.length, estimatedMinutes: estimateMinutes(tasks, items) };
}

/** Gemengde quiz uit één module: struikelblokken eerst, wat je al beheerst als laatste. */
export function buildQuiz(module, items = {}, count = 10, random = Math.random) {
  const weight = (t) => ({ struggle: 0, mastered: 2 })[statusOf(items[t.id])] ?? 1;
  const pick = (list) => shuffle(list, random).sort((a, b) => weight(a) - weight(b));
  const t = tasksOf(module);
  return interleave(roundRobin([t.words, t.sentences, t.cards, t.lines].map(pick), count));
}

// ---------- Wachtrij ----------

/** Zet de eerste taak `gap` plekken verderop, of achteraan als de rij korter is. */
export const requeue = ([current, ...rest], gap = 3) => [...rest.slice(0, gap), current, ...rest.slice(gap)];

export const startRun = (tasks) => ({
  queue: tasks.map((t) => ({ ...t, redemption: !!t.redemption, dropTiers: t.dropTiers ?? 0, copy: false })),
  done: 0, total: tasks.length, failures: {},
});

/**
 * Rondt de eerste taak af, of zet hem 3 tot 5 plekken verderop terug na een fout. Een herkansing telt pas
 * zonder hint. Na twee mislukte herkansingen wordt de vorm steeds makkelijker, daarna typ je het antwoord over.
 * Overtypen rondt altijd af: zo eindigt elke sessie.
 */
export function advanceRun(run, { outcome, hintsUsed = 0 }, random = Math.random) {
  const [task, ...rest] = run.queue;
  if (!task) return run;
  const failed = outcome === 'wrong' || (task.redemption && hintsUsed > 0);
  if (!failed || task.copy) return { ...run, queue: rest, done: run.done + 1 };
  const n = (run.failures[task.id] ?? 0) + 1;
  const again = { ...task, redemption: true, dropTiers: Math.max(0, n - 2), copy: n >= 4 };
  return { ...run, queue: requeue([again, ...rest], 3 + Math.floor(random() * 3)), failures: { ...run.failures, [task.id]: n } };
}
