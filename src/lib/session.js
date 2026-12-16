import { dayKey, isDue, statusOf } from './srs.js';
import { shuffle, splitArticle, normalise } from './text.js';

// Stelt oefensessies samen: de dagelijkse training en de quiz. Puur, getest in tests/learning.test.js.

/** Spreken is een andere vaardigheid dan begrijpen en krijgt daarom een eigen herhaalschema. */
export const productionId = (sentenceId) => `${sentenceId}:p`;

/** Past de wachtrij aan. 'again' zet het item drie plekken verderop, al het andere rondt het af. */
export function advanceQueue(queue, grade) {
  const [current, ...rest] = queue;
  return grade === 'again' ? [...rest.slice(0, 3), current, ...rest.slice(3)] : rest;
}

/** Alles wat de audiospeler van een item moet weten. */
export const toAudio = (x, es = x.es) => ({ id: x.id ?? x.lineId, es, audio: x.audio, audioVariants: x.audioVariants, voiceId: x.voiceId, speakerGender: x.speakerGender });
export const lineAudio = (line) => ({ ...toAudio(line), fixedVoice: true });

export function toCard(item, type) {
  const es = type === 'flashcards' ? item.frontEs : item.es;
  return {
    ...toAudio(item, es),
    nl: type === 'flashcards' ? item.backNl : item.nl,
    hint: type === 'flashcards' ? item.hint : item.pos,
    explanation: type === 'flashcards' ? item.explanation : item.note,
  };
}

/** Alle oefenbare onderdelen van een module, als taken voor de dagelijkse training. */
function tasksOf(m) {
  const { moduleId } = m;
  const words = m.words.map((x) => ({ id: x.id, kind: 'card', moduleId, card: toCard(x, 'words') }));
  const cards = m.flashcards.map((x) => ({ id: x.id, kind: 'card', moduleId, card: toCard(x, 'flashcards'), linkedWordId: x.linkedWordId }));
  const listen = m.sentences.map((x) => ({ id: x.id, kind: 'listen', moduleId, sentence: x }));
  const produce = m.sentences.map((x) => ({ id: productionId(x.id), kind: 'produce', moduleId, sentence: x }));
  const dialogue = (m.dialogues ?? []).flatMap((d) => d.lines.map((line, i) => ({ id: line.lineId, kind: 'dialogue', moduleId, dialogue: d, line, previous: d.lines[i - 1] ?? null })));
  return { words, cards, listen, produce, dialogue };
}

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

/** Wisselt leervormen én modules af. Een spreekopdracht komt altijd na het luisteren naar dezelfde zin. */
export function interleave(tasks) {
  const left = [...tasks];
  const out = [];
  while (left.length) {
    const last = out.at(-1);
    const allowed = left.filter((t) => t.kind !== 'produce' || !left.some((o) => o.kind === 'listen' && o.sentence.id === t.sentence.id));
    const size = (kind) => left.filter((t) => t.kind === kind).length;
    const kinds = [...new Set(allowed.map((t) => t.kind))].sort((a, b) => (a === last?.kind) - (b === last?.kind) || size(b) - size(a));
    const bucket = allowed.filter((t) => t.kind === kinds[0]);
    const next = bucket.slice(0, 6).find((t) => t.moduleId !== last?.moduleId) ?? bucket[0];
    left.splice(left.indexOf(next), 1);
    out.push(next);
  }
  return out;
}

const groupOf = (id) => (id.endsWith(':p') ? null : /-[wc]-\d+$/.test(id) ? 'cards' : 'sentences');

/** Hoeveel nieuwe items er vandaag al bij kwamen, per groep van de daglimiet. */
export function introducedToday(items, now) {
  const today = dayKey(now);
  const out = { cards: 0, sentences: 0 };
  for (const [id, x] of Object.entries(items)) {
    const group = groupOf(id);
    if (group && x.firstSeenDate && dayKey(x.firstSeenDate) === today) out[group]++;
  }
  return out;
}

const MAX_NEW_PRODUCTION = 3;

/**
 * Dagelijkse training: alles wat vandaag herhaald moet worden, plus nieuwe items tot de daglimiet.
 * `opened` bevat de moduleId's die je al hebt geopend; zonder geopende module begin je bij de eerste.
 */
export function buildDailySession(modules, items, opened, limits, now) {
  const all = modules.map((m) => ({ moduleId: m.moduleId, ...tasksOf(m) }));
  const due = all
    .flatMap((t) => [...t.words, ...t.cards, ...t.listen, ...t.produce, ...t.dialogue])
    .filter((t) => isDue(items[t.id], now))
    .sort((a, b) => Date.parse(items[a.id].nextReviewDate) - Date.parse(items[b.id].nextReviewDate));

  const active = all.filter((t) => opened.includes(t.moduleId));
  const source = active.length ? active : all.slice(0, 1);
  const fresh = (list) => list.filter((t) => !items[t.id]);
  const introduced = introducedToday(items, now);
  const room = { cards: Math.max(0, limits.newCards - introduced.cards), sentences: Math.max(0, limits.newSentences - introduced.sentences) };

  // Een woord en de flipcard over datzelfde woord komen niet op dezelfde dag nieuw binnen.
  const sibling = (t, out) => out.some((o) => o.linkedWordId === t.id || (t.linkedWordId && t.linkedWordId === o.id));
  const newCards = roundRobin(source.map((t) => alternate(fresh(t.cards), fresh(t.words))), room.cards, sibling);
  const newSentences = roundRobin(source.map((t) => alternate(fresh(t.listen), fresh(t.dialogue))), room.sentences);

  // Spreken volgt op begrijpen: alleen zinnen die je al kent of die eerder in deze sessie langskomen.
  const introducing = new Set(newSentences.map((t) => t.id));
  const spokenToday = Object.entries(items).filter(([id, x]) => id.endsWith(':p') && x.firstSeenDate && dayKey(x.firstSeenDate) === dayKey(now)).length;
  const newProduction = roundRobin(
    source.map((t) => fresh(t.produce).filter((p) => statusOf(items[p.sentence.id]) === 'learned' || introducing.has(p.sentence.id))),
    Math.max(0, MAX_NEW_PRODUCTION - spokenToday),
  );

  return {
    tasks: interleave([...due, ...newCards, ...newSentences, ...newProduction]),
    dueCount: due.length,
    newCount: newCards.length + newSentences.length,
    speakingCount: newProduction.length,
    introduced: introduced.cards + introduced.sentences,
    limit: limits.newCards + limits.newSentences,
  };
}

function distractors(pool, answer, field, random) {
  const seen = new Set([normalise(answer[field])]);
  const out = [];
  // Zelfde woordsoort eerst, anders verraadt de vorm het antwoord.
  const candidates = shuffle(pool, random).sort((a, b) => (b.pos === answer.pos) - (a.pos === answer.pos));
  for (const c of candidates) {
    const k = normalise(c[field]);
    if (seen.has(k) || c.nl === answer.nl || c.es === answer.es) continue;
    seen.add(k);
    out.push(c[field]);
    if (out.length === 3) break;
  }
  return out;
}

/** Stelt een gemengde quiz samen uit de module zelf. */
export function buildQuiz(module, items = {}, count = 10, random = Math.random) {
  const weight = (x) => ({ difficult: 0, learned: 2 })[statusOf(items[x.id])] ?? 1;
  const pick = (list) => shuffle(list, random).sort((a, b) => weight(a) - weight(b));
  const words = pick(module.words);
  const nouns = pick(module.words.filter((w) => (w.gender === 'm' || w.gender === 'v') && /^(el|la) /.test(w.es) && !(w.gender === 'v' && w.es.startsWith('el '))));
  const sentences = pick(module.sentences);
  const choice = (kind, item, pool, field) => ({
    kind, item, answer: item[field], options: shuffle([item[field], ...distractors(pool, item, field, random)], random),
  });
  const makers = {
    meaning: () => { const w = words.shift(); return w && choice('meaning', w, module.words, 'nl'); },
    listen: () => { const s = sentences.shift(); return s && choice('listen', s, module.sentences, 'nl'); },
    type: () => { const w = words.shift(); return w && { kind: 'type', item: w, answer: w.es, accepted: module.words.filter((x) => x.nl === w.nl).map((x) => x.es) }; },
    article: () => { const w = nouns.shift(); return w && { kind: 'article', item: w, answer: splitArticle(w.es)[0], options: ['el', 'la'] }; },
    reverse: () => { const w = words.shift(); return w && choice('reverse', w, module.words, 'es'); },
  };
  const order = ['meaning', 'listen', 'type', 'article', 'reverse'];
  const out = [];
  for (let i = 0, misses = 0; out.length < count && misses < order.length; i++) {
    const q = makers[order[i % order.length]]();
    if (q) { out.push(q); misses = 0; } else misses++;
  }
  return out;
}
