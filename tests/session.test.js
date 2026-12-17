import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeAttempt, newRecord } from '../src/lib/srs.js';
import { advanceRun, buildDailySession, buildQuiz, buildStruggleSession, interleave, introducedToday, startRun, tasksOf } from '../src/lib/session.js';
import { readModules } from '../scripts/lib/modules.js';

const now = new Date(2026, 0, 10, 15).getTime();
const day = (n) => new Date(2026, 0, 10 + n, 15).getTime();
const modules = readModules().map((m) => m.data);
const limits = { newCards: 10, newSentences: 5 };
const good = { isCorrect: true, wrongAttemptsInTurn: 0, hintsUsed: 0, slowAudioReplays: 0, responseTimeMs: 2000, length: 10, mode: 'choice', tier: 4 };
const reviewed = (at) => gradeAttempt(undefined, good, at).record;
const isCard = (t) => ['word', 'flashcard'].includes(t.source);

test('daglimiet, geopende modules en afwisseling', () => {
  const s = buildDailySession(modules, {}, limits, now, ['beg-01', 'beg-03']);
  assert.deepEqual([s.tasks.filter(isCard).length, s.tasks.length, s.newCount, s.dueCount, s.dueLeft], [10, 15, 15, 0, 0]);
  assert.equal(new Set(s.tasks.map((t) => t.source)).size, 4);
  assert.deepEqual([...new Set(s.tasks.map((t) => t.moduleId))].sort(), ['beg-01', 'beg-03']);
  assert.equal(new Set(s.tasks.map((t) => t.id)).size, 15);
  const ten = s.tasks.slice(0, 10).map((t) => t.source);
  assert.ok(ten.every((k, i) => i === 0 || k !== ten[i - 1]), ten.join(' '));
  assert.ok(s.estimatedMinutes >= 1 && s.estimatedMinutes <= 10);
  assert.deepEqual([...new Set(buildDailySession(modules, {}, limits, now).tasks.map((t) => t.moduleId))], ['beg-01'], 'zonder geopende module begin je bij de eerste');
  const words = new Set(s.tasks.filter((t) => t.source === 'word').map((t) => t.id));
  assert.ok(s.tasks.every((t) => !words.has(t.raw.linkedWordId)), 'woord en kaart over hetzelfde woord niet op één dag');
});

test('herhalingen tellen niet mee voor de limiet, nieuwe van vandaag wel', () => {
  const items = { 'beg-02-c-001': reviewed(day(-3)), 'beg-02-s-001': reviewed(day(-3)) };
  for (let i = 1; i <= 8; i++) items[`beg-01-w-00${i}`] = reviewed(now);
  assert.deepEqual(introducedToday(items, now), { cards: 8, sentences: 0 });
  const s = buildDailySession(modules, items, limits, now);
  assert.equal(s.dueCount, 2);
  assert.equal(s.tasks.filter(isCard).length, 1 + 2);
  const off = buildDailySession(modules, items, { newCards: 0, newSentences: 0 }, now);
  assert.deepEqual([off.newCount, off.tasks.length], [0, 2]);
  assert.equal(buildDailySession(modules, { 'beg-01-w-001': reviewed(now) }, { newCards: 0, newSentences: 0 }, now).estimatedMinutes, 0);
});

test('hoogstens 40 herhalingen per sessie, de rest blijft staan', () => {
  const ids = modules.flatMap((m) => m.words.map((w) => w.id)).slice(0, 60);
  const s = buildDailySession(modules, Object.fromEntries(ids.map((id) => [id, reviewed(day(-5))])), { newCards: 0, newSentences: 0 }, now);
  assert.deepEqual([s.tasks.length, s.dueCount, s.dueLeft], [40, 40, 20]);
});

test('afgebroken sessie: een open fout komt terug als herkansing, vooraan', () => {
  const missed = gradeAttempt(reviewed(day(-5)), { ...good, isCorrect: false }, now).record;
  const items = { 'beg-01-w-001': reviewed(day(-5)), 'beg-01-w-002': missed };
  const off = { newCards: 0, newSentences: 0 };
  const s = buildDailySession(modules, items, off, now);
  assert.deepEqual(s.tasks.map((t) => [t.id, !!t.redemption]), [['beg-01-w-002', true], ['beg-01-w-001', false]]);
  assert.equal(startRun(s.tasks).queue[0].redemption, true);
  const tomorrow = buildDailySession(modules, items, off, day(1)).tasks.find((t) => t.id === 'beg-01-w-002');
  assert.ok(!tomorrow.redemption, 'de volgende dag is het een gewone beurt');
});

test('struikelblok-sessie: hoogstens 10, de lastigste eerst, zonder invloed op het schema', () => {
  const ids = modules[0].words.slice(0, 12).map((w) => w.id);
  const items = Object.fromEntries(ids.map((id, i) => [id, { ...newRecord(now), isStruggle: true, consecutiveErrors: i }]));
  items['beg-01-w-020'] = newRecord(now);
  const s = buildStruggleSession(modules, items, now);
  assert.deepEqual([s.tasks.length, s.total], [10, 12]);
  assert.ok(s.tasks.every((t) => t.micro) && s.tasks.some((t) => t.id === ids[11]) && !s.tasks.some((t) => t.id === ids[0]));
  assert.deepEqual(buildStruggleSession(modules, {}, now), { tasks: [], total: 0, estimatedMinutes: 0 });
});

test('wisselen raakt nooit een taak kwijt', () => {
  const tasks = modules.flatMap((m) => Object.values(tasksOf(m)).flat());
  assert.equal(new Set(interleave(tasks).map((t) => t.id)).size, 457);
});

test('gemist komt 3 tot 5 plekken later terug', () => {
  const start = startRun('abcdefg'.split('').map((id) => ({ id })));
  const ids = (run) => run.queue.map((t) => t.id).join('');
  assert.deepEqual([0, 0.5, 0.99].map((r) => ids(advanceRun(start, { outcome: 'wrong' }, () => r))), ['bcdaefg', 'bcdeafg', 'bcdefag']);
  const next = advanceRun(start, { outcome: 'friction', hintsUsed: 1 });
  assert.deepEqual([ids(next), next.done, next.total], ['bcdefg', 1, 7], 'een hint bij de eerste beurt is geen fout');
  const missed = advanceRun(startRun([{ id: 'a' }]), { outcome: 'wrong' });
  assert.deepEqual([missed.queue[0].redemption, missed.failures], [true, { a: 1 }]);
  assert.equal(advanceRun(missed, { outcome: 'friction', hintsUsed: 1 }).queue.length, 1, 'een herkansing met hint telt niet');
  assert.equal(advanceRun(missed, { outcome: 'clean', hintsUsed: 0 }).queue.length, 0);
});

test('quiz: unieke taken uit één module, struikelblokken eerst', () => {
  for (const m of modules) {
    const quiz = buildQuiz(m);
    assert.equal(quiz.length, 10, m.moduleId);
    assert.equal(new Set(quiz.map((t) => t.id)).size, 10);
    assert.ok(quiz.every((t) => t.moduleId === m.moduleId));
  }
  const id = modules[0].words.at(-1).id;
  assert.ok(buildQuiz(modules[0], { [id]: { ...newRecord(now), isStruggle: true } }).some((t) => t.id === id));
});
