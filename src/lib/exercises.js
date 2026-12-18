import { checkTyped, diffWords, foldSpanish, normalise, shuffle, splitArticle, VERBS } from './text.js';
import { presentStage } from './srs.js';

// Bouwt bij elk onderdeel de oefening die bij het niveau past. Puur, getest in tests/exercises.test.js.
//
// 0 = betekenis kiezen of drie stukken leggen, 1 = blokjes of Spaans kiezen, 2 = gat invullen,
// 3 = dictee, 4 = zelf vertalen. Zonder Spaanse stem wordt luisteren lezen en dictee vertalen of blokjes.

const MAX_TILES = 8;

/** Alles wat de audiospeler van een item moet weten. */
export const toAudio = (x, es = x.es) => ({ id: x.id ?? x.lineId, es, audio: x.audio, audioVariants: x.audioVariants, voiceId: x.voiceId, speakerGender: x.speakerGender });
export const lineAudio = (line) => ({ ...toAudio(line), fixedVoice: true });

const words = (text) => text.split(/\s+/).filter(Boolean);
const same = (a, b) => normalise(a) === normalise(b);
const strip = (text) => text.replace(/[¿?¡!.,:;«»"…()]/g, '').trim();
const linesOf = (m) => (m.dialogues ?? []).flatMap((d) => d.lines);

/** Eén vorm voor woorden, kaarten, zinnen en dialoogregels. */
function contentOf({ source, raw }) {
  const es = source === 'flashcard' ? raw.frontEs : raw.es;
  const alternatives = raw.acceptedAlternatives ?? [];
  const short = words(es).length < 3 && !/…|\.\.\./.test(es);
  return {
    es, short,
    nl: source === 'flashcard' ? raw.backNl : raw.nl,
    literalNl: raw.literalNl ?? null,
    chunks: raw.wordBreakdown ?? [],
    grammarTip: raw.grammarTip ?? raw.grammarNote ?? null,
    note: raw.explanation ?? raw.note ?? null,
    accepted: [es, ...alternatives],
    // Zonder lijst met andere goede antwoorden zou een goede vertaling fout gerekend worden: dan liever dictee.
    translatable: source === 'word' || alternatives.length > 0 || (source === 'flashcard' && short),
    audio: source === 'line' ? lineAudio(raw) : toAudio(raw, es),
  };
}

// ---------- Blokjes ----------

const startsSentence = (tokens, i) => i === 0 || /[.?!…]["»)]*$/.test(tokens[i - 1]) || /^[¿¡]/.test(tokens[i]);

const nameCache = new WeakMap(); // per module
function namesOf(m) {
  if (nameCache.has(m)) return nameCache.get(m);
  const names = new Set();
  const plain = new Set();
  for (const d of m.dialogues ?? []) for (const s of Object.values(d.speakers ?? {})) names.add(normalise(s.name));
  for (const b of m.sentences.flatMap((s) => s.wordBreakdown)) if (same(b.es, b.nl) && /\p{Lu}/u.test(b.es)) words(b.es).forEach((w) => names.add(normalise(w)));
  for (const es of [...m.sentences.map((s) => s.es), ...m.words.map((w) => w.exampleEs ?? ''), ...linesOf(m).map((l) => l.es)]) {
    const tokens = words(es);
    tokens.forEach((t, i) => { if (!startsSentence(tokens, i)) (/^\p{Lu}/u.test(strip(t)) ? names : plain).add(normalise(t)); });
  }
  for (const w of plain) names.delete(w); // 'De' uit een achternaam is elders gewoon 'de'
  nameCache.set(m, names);
  return names;
}
/** Namen houden hun hoofdletter. Een hoofdletter midden in een zin is een naam. */
const namesIn = (modules) => new Set(modules.flatMap((m) => [...namesOf(m)]));

/** Losse woorden zonder leestekens, en zonder hoofdletter die de volgorde verraadt. */
function bareWords(es, names) {
  const tokens = words(es);
  return tokens.map((t, i) => {
    const w = strip(t);
    return startsSentence(tokens, i) && !names.has(normalise(w)) ? w.charAt(0).toLowerCase() + w.slice(1) : w;
  });
}

/** Verdeelt een lijst in hoogstens `count` aansluitende groepen van ongeveer gelijke grootte. */
export function inGroups(list, count) {
  const n = Math.min(count, list.length);
  return Array.from({ length: n }, (_, i) => list.slice(Math.round((i * list.length) / n), Math.round(((i + 1) * list.length) / n)));
}

/** De zin als stukken: de woordgroepen uit de les, of losse woorden als die er niet zijn. */
function partsOf(content, names, single = false) {
  const bare = bareWords(content.es, names);
  if (single || !content.chunks.length) return bare;
  let at = 0;
  return content.chunks.map((c) => bare.slice(at, (at += words(c.es).length)).join(' '));
}

function tileExercise(content, names, count, single, random) {
  const texts = inGroups(partsOf(content, names, single), count).map((g) => g.filter(Boolean).join(' ')).filter(Boolean);
  const all = texts.map((text, i) => ({ id: `t${i}`, text }));
  const solved = (list) => content.accepted.some((a) => same(a, list.map((t) => t.text).join(' ')));
  let tiles = shuffle(all, random);
  // Korte zinnen liggen na het schudden vaak toevallig al goed: schuif ze dan door.
  for (let i = 0; i < tiles.length && solved(tiles); i++) tiles = [...tiles.slice(1), tiles[0]];
  return { mode: 'tiles', tiles, solution: all.map((t) => t.id), length: tiles.length };
}

// ---------- Keuzes ----------

const senses = (nl) => nl.replace(/\(.*?\)/g, ' ').split(/[,;/]/).map(normalise).filter(Boolean);
const overlaps = (a, b) => { const s = new Set(senses(a)); return senses(b).some((x) => s.has(x)); };

/** Kiest foute opties: eerst dezelfde woordsoort uit dezelfde module, en ongeveer even lang. */
export function pickDistractors(candidates, answer, count, random) {
  const seen = new Set([foldSpanish(normalise(answer.text))]);
  const score = (c) => (c.home ? 0 : 4) + (c.kind === answer.kind ? 0 : 8) + Math.min(3, Math.abs(c.text.length - answer.text.length) / 6);
  const out = [];
  for (const c of shuffle(candidates, random).sort((a, b) => score(a) - score(b))) {
    const key = foldSpanish(normalise(c.text));
    if (!key || seen.has(key) || (c.nl && answer.nl && overlaps(c.nl, answer.nl))) continue;
    seen.add(key);
    out.push(c.text);
    if (out.length === count) break;
  }
  return out;
}

function withOptions(answer, distractors, lang, random) {
  const options = shuffle([answer, ...distractors], random).map((text, i) => ({ id: `o${i}`, text, lang }));
  return { options, correctId: options.find((o) => o.text === answer).id };
}

function choiceExercise(task, content, pool, lang, count, random) {
  const pick = { word: (m) => m.words, flashcard: (m) => m.flashcards, sentence: (m) => [...m.sentences, ...linesOf(m)], line: (m) => [...linesOf(m), ...m.sentences] }[task.source];
  const candidates = pool.flatMap((m) => pick(m).map((x) => {
    const [es, nl] = [x.es ?? x.frontEs, x.nl ?? x.backNl];
    return { text: lang === 'es' ? es : nl, nl, es, kind: x.pos ?? x.category ?? null, home: m.moduleId === task.moduleId };
  })).filter((c) => !same(c.es, content.es));
  const answer = { text: lang === 'es' ? content.es : content.nl, nl: content.nl, kind: task.raw.pos ?? task.raw.category ?? null };
  return { mode: 'choice', ...withOptions(answer.text, pickDistractors(candidates, answer, count - 1, random), lang, random), length: content.es.length };
}

// ---------- Gat in de zin ----------

const DETERMINERS = /^(el|la|los|las|un|una|unos|unas|mi|mis|tu|tus|su|sus|nuestro|nuestra|este|esta|estos|estas|del|al) /;
const ADVERBS = new Set(['como']); // ook 'zoals': alleen een werkwoord als de les dat zegt

function isVerb(text, nl = '') {
  const t = normalise(text);
  if (DETERMINERS.test(t)) return false;
  return t.split(' ').some((w) => VERBS.has(w) && (!ADVERBS.has(w) || /^ik\b/i.test(nl)));
}

/** Welk stuk laten we weg? Liefst het werkwoord, anders het langste stuk. Nooit een naam of iets dat er twee keer staat. */
export function pickCloze(content, names) {
  const parts = partsOf(content, names).map((text, i) => ({ text, i, verb: isVerb(text, content.chunks[i]?.nl) }));
  const usable = parts.filter((p) => p.text && !words(p.text).every((w) => names.has(normalise(w))) && parts.filter((q) => same(p.text, q.text)).length === 1);
  const list = usable.length ? usable : parts;
  return list.find((p) => p.verb) ?? list.reduce((a, b) => (b.text.length > a.text.length ? b : a));
}

/** Zet de zin om het gat heen. Leestekens en spaties horen bij `before` en `after`, dus plak ze er zonder spatie aan vast. */
function cut(es, from, count) {
  const tokens = words(es);
  const gap = tokens.slice(from, from + count).join(' ');
  const [, lead] = gap.match(/^([¿¡«"(]*)/);
  const [, tail] = gap.match(/([.,;:?!…»")]*)$/);
  const before = tokens.slice(0, from).join(' ');
  const after = tokens.slice(from + count).join(' ');
  return { before: `${before ? `${before} ` : ''}${lead}`, after: `${tail}${after ? ` ${after}` : ''}` };
}

function sentenceCloze(task, content, pool, names, random) {
  const gap = pickCloze(content, names);
  const parts = partsOf(content, names);
  const from = parts.slice(0, gap.i).reduce((n, p) => n + words(p).length, 0);
  const inSentence = new Set(parts.map(normalise));
  const candidates = pool.flatMap((m) => {
    const home = m.moduleId === task.moduleId;
    const texts = content.chunks.length
      ? m.sentences.flatMap((s) => { const c = { es: s.es, chunks: s.wordBreakdown }; return partsOf(c, names).map((text, i) => [text, s.wordBreakdown[i].nl]); })
      : [...m.flashcards.map((c) => c.frontEs), ...linesOf(m).map((l) => l.es)].flatMap((es) => bareWords(es, names).map((text) => [text, '']));
    return texts.filter(([t]) => !inSentence.has(normalise(t)) && !words(t).every((w) => names.has(normalise(w)))).map(([text, nl]) => ({ text, home, kind: isVerb(text, nl) }));
  });
  const wrong = pickDistractors(candidates, { text: gap.text, kind: gap.verb }, 2, random);
  return { mode: 'cloze', cloze: cut(content.es, from, words(gap.text).length), ...withOptions(gap.text, wrong, 'es', random), target: content.es, length: content.es.length };
}

/** Een woord weglaten uit zijn voorbeeldzin. Lukt alleen als het er letterlijk in staat. */
function exampleCloze(task, pool, random) {
  const { raw } = task;
  const lemma = splitArticle(raw.es)[1];
  const tokens = words(raw.exampleEs ?? '').map(normalise);
  const size = words(lemma).length;
  const at = tokens.findIndex((_, i) => tokens.slice(i, i + size).join(' ') === normalise(lemma));
  if (at < 0) return null;
  const candidates = pool.flatMap((m) => m.words.map((w) => ({ text: splitArticle(w.es)[1], nl: w.nl, kind: w.pos, home: m.moduleId === task.moduleId })))
    .filter((c) => !tokens.includes(normalise(c.text)));
  const wrong = pickDistractors(candidates, { text: lemma, nl: raw.nl, kind: raw.pos }, 2, random);
  return { mode: 'cloze', cloze: cut(raw.exampleEs, at, size), ...withOptions(lemma, wrong, 'es', random), target: raw.exampleEs, promptNl: raw.exampleNl, length: raw.exampleEs.length };
}

const VOWELS = { a: 'aeo', e: 'eia', i: 'iea', o: 'oua', u: 'uoe', á: 'áéó', é: 'éíá', í: 'íéá', ó: 'óúá', ú: 'úóé' };
/** Eén klinker weglaten. Voor losse woorden die niet letterlijk in hun voorbeeldzin staan. */
function letterCloze(es, random) {
  const spots = [...es].map((c, i) => [c, i]).filter(([c, i]) => VOWELS[c] && i > 0);
  if (!spots.length) return null;
  const [vowel, at] = spots.find(([c]) => 'áéíóú'.includes(c)) ?? spots[Math.floor(spots.length / 2)];
  return { mode: 'cloze', cloze: { before: es.slice(0, at), after: es.slice(at + 1) }, ...withOptions(vowel, [...VOWELS[vowel]].filter((v) => v !== vowel), 'es', random), target: es, length: es.length };
}

// ---------- Samenstellen ----------

const firstLetters = (es) => words(es).map((w) => { const s = strip(w); return s.length > 1 ? `${s[0]}…` : s; }).join(' ');
const formality = (nl) => (/\b(u|uw)\b/i.test(nl) ? ' Spreek de ander aan met usted.' : /\b(jij|jou|jouw)\b/i.test(nl) ? ' Spreek de ander aan met tú.' : '');

/** Niveau van deze beurt: struikelblokken en mislukte herkansingen krijgen een makkelijkere vorm. */
export const tierOf = (task, record) => Math.max(0, presentStage(record) - (task.dropTiers ?? 0));

/**
 * pool: de geladen modules (of één module), voor de foute opties. hasVoice: kan dit item klinken (opname of Spaanse stem)?
 * Staat `audioFirst` uit en is `promptEs` leeg, speel de audio dan pas na de controle: anders hoor je het antwoord.
 */
export function buildExercise(task, { record, pool = [], hasVoice = true, random = Math.random } = {}) {
  const modules = [pool].flat().filter((m) => m && !m.error);
  const names = namesIn(modules);
  const content = contentOf(task);
  const { es, nl, short, translatable } = content;
  const tier = tierOf(task, record);
  const wordCount = words(es).length;
  const tiles = (count, single) => tileExercise(content, names, count, single, random);
  const letter = () => letterCloze(es, random) ?? choiceExercise(task, content, modules, 'es', 3, random);

  let body;
  if (task.copy) {
    body = { mode: 'typing', instruction: 'Typ het antwoord over', promptEs: es, promptNl: nl, audioFirst: true, length: es.length };
  } else if (tier === 0) {
    const guided = task.source === 'sentence' && random() < 0.5;
    body = guided
      ? { ...tiles(3), instruction: 'Zet de drie stukken in de goede volgorde', promptNl: nl, audioFirst: true }
      : { ...choiceExercise(task, content, modules, 'nl', 3, random), instruction: hasVoice ? 'Luister. Wat betekent dit?' : 'Wat betekent dit?', promptEs: hasVoice ? null : es, audioFirst: true };
  } else if (tier === 1) {
    body = task.source === 'word' || wordCount < 3
      ? { ...choiceExercise(task, content, modules, 'es', 4, random), instruction: 'Hoe zeg je dit in het Spaans?', promptNl: nl }
      : { ...tiles(MAX_TILES, content.chunks.length < 4), instruction: 'Zet de zin in de goede volgorde', promptNl: nl };
  } else if (tier === 2) {
    const example = task.source === 'word' ? exampleCloze(task, modules, random) : null;
    if (example) body = { ...example, instruction: 'Welk woord ontbreekt?' };
    else if (task.source === 'word' || wordCount < 3) {
      const gap = letter();
      body = { ...gap, instruction: gap.mode === 'cloze' ? 'Welke letter ontbreekt?' : 'Hoe zeg je dit in het Spaans?', promptNl: nl, audioFirst: true };
    } else body = { ...sentenceCloze(task, content, modules, names, random), instruction: hasVoice ? 'Luister. Wat ontbreekt er?' : 'Wat ontbreekt er?', promptNl: hasVoice ? null : nl, audioFirst: true };
  } else if (hasVoice && (tier === 3 || !translatable)) {
    body = { mode: 'typing', instruction: 'Luister en typ wat je hoort', audioFirst: true, length: es.length };
  } else if (translatable) {
    const article = task.source === 'word' && task.raw.gender && splitArticle(es)[0] ? ', met het lidwoord erbij.' : '.';
    body = { mode: 'typing', instruction: `Vertaal naar het Spaans${article}${formality(nl)}`, promptNl: nl, length: es.length };
  } else {
    body = { ...tiles(MAX_TILES, true), instruction: 'Zet de zin in de goede volgorde', promptNl: nl };
  }

  const exercise = {
    id: task.id, moduleId: task.moduleId, source: task.source, tier, isStruggle: !!record?.isStruggle,
    promptNl: null, promptEs: null, options: null, correctId: null, tiles: null, cloze: null, target: es,
    ...body,
    audio: hasVoice ? content.audio : null,
    audioFirst: hasVoice && !!body.audioFirst,
    context: task.previous ? { name: task.dialogue?.speakers?.[task.previous.speaker]?.name ?? '', es: task.previous.es, nl: task.previous.nl } : null,
    // Alle goede antwoorden, voor checkExercise. Bij dictee en overtypen telt alleen wat je hoort of ziet.
    accepted: body.mode === 'typing' && (body.audioFirst || task.copy) ? [es] : content.accepted,
    copy: !!task.copy,
    explanation: { es, nl, literalNl: content.literalNl, chunks: content.chunks, grammarTip: content.grammarTip, note: content.note },
  };
  return { ...exercise, hints: hintsFor(exercise, task) };
}

function hintsFor(ex, { source, raw }) {
  if (ex.copy) return [];
  const hints = [];
  if (!ex.promptNl && ex.options?.[0].lang !== 'nl') hints.push({ label: 'Vertaling', text: ex.explanation.nl });
  if (ex.options?.[0].lang === 'nl') {
    if (!ex.promptEs) hints.push({ label: 'Spaanse tekst', text: ex.explanation.es });
    if (source === 'flashcard' && raw.hint) hints.push({ label: 'Uitleg', text: raw.hint });
    if (source === 'word' && raw.exampleEs) hints.push({ label: 'Voorbeeldzin', text: raw.exampleEs });
  }
  if (ex.mode === 'tiles') hints.push({ label: 'Eerste blokje', text: ex.tiles.find((t) => t.id === ex.solution[0]).text });
  if (ex.mode === 'typing') hints.push({ label: 'Eerste letters', text: firstLetters(ex.target) });
  return hints;
}

/** Staan er precies twee blokjes verwisseld? Bij drie blokjes zegt dat niets. */
function oneSwap(given, solution) {
  if (solution.length < 4 || given.length !== solution.length) return false;
  const off = solution.flatMap((id, i) => (id === given[i] ? [] : [i]));
  return off.length === 2 && given[off[0]] === solution[off[1]] && given[off[1]] === solution[off[0]];
}

/** answer: optie-id, lijst met tegel-id's, of getypte tekst. */
export function checkExercise(exercise, answer) {
  if (exercise.mode === 'typing') return checkTyped(String(answer ?? ''), exercise.copy ? [exercise.target] : exercise.accepted, exercise.copy ? null : exercise.promptNl);
  if (exercise.mode === 'tiles') {
    const ids = Array.isArray(answer) ? answer : [];
    const given = ids.map((id) => exercise.tiles.find((t) => t.id === id)?.text ?? '').join(' ');
    const match = exercise.accepted.find((a) => same(a, given));
    if (match) return { verdict: 'correct', given, expected: match, diff: diffWords(match, given), message: 'Helemaal goed!' };
    const almost = oneSwap(ids, exercise.solution);
    return { verdict: almost ? 'almost' : 'wrong', given, expected: exercise.target, diff: diffWords(exercise.target, given), message: almost ? 'Bijna goed. Twee blokjes staan nog verkeerd om.' : 'Nog niet goed. Kijk goed naar het antwoord.' };
  }
  const text = (id) => exercise.options.find((o) => o.id === id)?.text ?? '';
  const correct = answer === exercise.correctId;
  return { verdict: correct ? 'correct' : 'wrong', given: text(answer), expected: text(exercise.correctId), diff: [], message: correct ? 'Helemaal goed!' : 'Nog niet goed. Kijk goed naar het antwoord.' };
}
