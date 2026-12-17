import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExercise, checkExercise, tierOf } from '../src/lib/exercises.js';
import { tasksOf } from '../src/lib/session.js';
import { newRecord } from '../src/lib/srs.js';
import { foldSpanish, normalise } from '../src/lib/text.js';
import { readModules } from '../scripts/lib/modules.js';

const modules = readModules().map((m) => m.data);
const tasks = modules.flatMap((m) => Object.values(tasksOf(m)).flat());
const at = (masteryStage, more = {}) => ({ ...newRecord(0), masteryStage, ...more });
const byId = (id) => tasks.find((t) => t.id === id);
const build = (id, stage, more) => buildExercise(byId(id), { record: at(stage), pool: modules, random: () => 0.7, ...more });
const right = (ex) => ({ typing: ex.target, tiles: ex.solution, choice: ex.correctId, cloze: ex.correctId })[ex.mode];

/** Vaste reeks 'willekeurige' getallen, zodat een fout altijd te herhalen is. */
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('alle onderdelen: geldige oefening op elk niveau, met en zonder stem', () => {
  assert.equal(tasks.length, 457);
  let built = 0;
  for (const [n, task] of tasks.entries()) for (const hasVoice of [true, false]) for (let stage = 0; stage < 5; stage++) for (const seed of [1, 2]) {
    const pool = seed === 1 ? modules : modules.find((m) => m.moduleId === task.moduleId);
    const ex = buildExercise(task, { record: at(stage), pool, hasVoice, random: seeded(seed * 1000 + n) });
    const label = `${task.id} niveau ${stage} ${hasVoice ? 'met' : 'zonder'} stem (${ex.mode})`;
    built++;
    assert.equal(ex.tier, stage, label);
    assert.equal(checkExercise(ex, right(ex)).verdict, 'correct', label);
    assert.ok(ex.instruction && ex.length > 0 && ex.explanation.es && ex.explanation.nl, label);
    assert.equal(!!ex.audio, hasVoice, label);
    assert.ok(ex.audioFirst || ex.promptNl || ex.promptEs, `${label}: geen opdracht`);
    assert.ok(hasVoice || !ex.audioFirst, label);
    if (ex.options) {
      const keys = ex.options.map((o) => foldSpanish(normalise(o.text)));
      const letters = ex.options.every((o) => o.text.length === 1);
      if (!letters) assert.equal(new Set(keys).size, keys.length, `${label}: dubbele optie`);
      assert.equal(new Set(ex.options.map((o) => o.text)).size, ex.options.length, label);
      assert.ok(ex.options.length >= 3, `${label}: ${ex.options.length} opties`);
      const answer = ex.options.find((o) => o.id === ex.correctId).text;
      assert.equal(ex.options.filter((o) => normalise(o.text) === normalise(answer)).length, 1, label);
      for (const o of ex.options.filter((x) => x.id !== ex.correctId)) assert.equal(checkExercise(ex, o.id).verdict, 'wrong', label);
      if (ex.cloze) assert.equal(normalise(ex.cloze.before + answer + ex.cloze.after), normalise(ex.target), label);
    }
    if (ex.tiles) {
      assert.ok(ex.tiles.length >= 2 && ex.tiles.length <= 9, `${label}: ${ex.tiles.length} blokjes`);
      assert.notEqual(checkExercise(ex, ex.tiles.map((t) => t.id)).verdict, 'correct', `${label}: ligt al goed`);
    }
    if (ex.mode === 'typing') assert.equal(checkExercise(ex, foldSpanish(ex.target)).verdict, foldSpanish(ex.target) === ex.target.normalize('NFD') ? 'correct' : 'accent', label);
  }
  assert.equal(built, 457 * 20);
});

test('niveaus lopen op: kiezen, blokjes, gat, dictee, vertalen', () => {
  const modes = [0, 1, 2, 3, 4].map((s) => build('beg-01-s-001', s).mode);
  assert.deepEqual(modes, ['choice', 'tiles', 'cloze', 'typing', 'typing']);
  assert.equal(build('beg-01-s-001', 3).promptNl, null);
  assert.ok(build('beg-01-s-001', 4).promptNl);
  assert.equal(build('beg-01-s-001', 2).cloze.before, '¡Hola! ');
  const guided = build('beg-01-s-001', 0, { random: () => 0.1 });
  assert.deepEqual([guided.mode, guided.tiles.length], ['tiles', 3]);
});

test('zinnen zonder alternatieven: dictee, en zonder stem blokjes', () => {
  const plain = tasks.filter((t) => t.source === 'sentence' && !t.raw.acceptedAlternatives?.length);
  assert.equal(plain.length, 45);
  for (const t of plain) for (const stage of [3, 4]) {
    assert.equal(buildExercise(t, { record: at(stage), pool: modules }).promptNl, null);
    assert.equal(buildExercise(t, { record: at(stage), pool: modules, hasVoice: false }).mode, 'tiles');
  }
});

test('de opdracht verklapt het antwoord niet', () => {
  for (const t of tasks) for (let stage = 0; stage < 5; stage++) {
    const ex = buildExercise(t, { record: at(stage), pool: modules });
    if (ex.mode !== 'choice' || ex.options[0].lang !== 'nl') assert.equal(ex.promptEs, null, t.id);
  }
});

test('struikelblok en herkansing zijn makkelijker, overtypen toont het antwoord', () => {
  const task = byId('beg-01-s-001');
  assert.equal(tierOf(task, at(3, { isStruggle: true })), 2);
  assert.equal(tierOf({ ...task, dropTiers: 1 }, at(3, { isStruggle: true })), 1);
  assert.equal(tierOf({ ...task, dropTiers: 2 }, at(1)), 0);
  const copy = buildExercise({ ...task, copy: true }, { record: at(2), pool: modules });
  assert.deepEqual([copy.mode, copy.promptEs, copy.hints], ['typing', task.raw.es, []]);
  assert.equal(checkExercise(copy, task.raw.es).verdict, 'correct');
});

test('blokjes: één verwisseling is bijna goed, een andere goede volgorde is goed', () => {
  const ex = build('beg-01-s-001', 1);
  const [a, b, ...rest] = ex.solution;
  assert.equal(checkExercise(ex, [b, a, ...rest]).verdict, 'almost');
  assert.equal(checkExercise(ex, [...ex.solution].reverse()).verdict, 'wrong');
  assert.equal(checkExercise(ex, [a]).verdict, 'wrong');
  assert.equal(checkExercise({ ...ex, accepted: [ex.target, [b, a, ...rest].map((id) => ex.tiles.find((t) => t.id === id).text).join(' ')] }, [b, a, ...rest]).verdict, 'correct');
});

test('blokjes verklappen het begin niet met een hoofdletter, namen houden hem', () => {
  const texts = (id) => build(id, 1).tiles.map((t) => t.text);
  assert.ok(texts('beg-01-s-001').includes('hola') && texts('beg-01-s-001').includes('Carlos'));
  const domingo = tasks.find((t) => t.raw.es === '¿Domingo? ¿De verdad?');
  assert.deepEqual(texts(domingo.id).sort(), ['de', 'domingo', 'verdad']);
});

test('dialoogregel krijgt de vorige regel als context', () => {
  const ex = build('beg-01-d-001-l-02', 3);
  assert.equal(ex.context.name, 'Carlos');
  assert.ok(ex.audio.fixedVoice);
  assert.equal(build('beg-01-d-001-l-01', 3).context, null);
});

test('dictee: alleen de zin die je hoort telt, niet een andere goede vertaling', () => {
  for (const m of modules) for (const raw of m.sentences.filter((s) => s.acceptedAlternatives?.length)) {
    const task = { id: raw.id, moduleId: m.moduleId, source: 'sentence', raw };
    const ex = buildExercise(task, { record: { masteryStage: 3 }, pool: modules, hasVoice: true });
    assert.equal(ex.mode, 'typing');
    assert.deepEqual(ex.accepted, [raw.es]);
    assert.equal(checkExercise(ex, raw.es).verdict, 'correct');
  }
});
