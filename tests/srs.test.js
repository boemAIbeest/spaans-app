import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, dayKey, dayStart, flipRecord, gradeAttempt, isDue, isLearned, newRecord, presentStage, statusOf } from '../src/lib/srs.js';
import { advanceRun, startRun } from '../src/lib/session.js';

const day = (n) => new Date(2026, 0, 10 + n, 15).getTime();
const now = day(0);
const CLEAN = { isCorrect: true, wrongAttemptsInTurn: 0, hintsUsed: 0, slowAudioReplays: 0, responseTimeMs: 3000, length: 10, mode: 'choice', tier: 4, redemption: false, micro: false };
const clean = (x = {}) => ({ ...CLEAN, ...x });
const hint = { ...CLEAN, hintsUsed: 1 };
const wrong = { ...CLEAN, isCorrect: false };
const play = (record, ...steps) => steps.reduce((r, [attempt, at]) => gradeAttempt(r, attempt, at).record, record);

test('vlot goed: 1, 4, 11, 28 dagen en elke keer een niveau hoger', () => {
  let r;
  const seen = [];
  for (let at = 0, i = 0; i < 4; i++) {
    r = gradeAttempt(r, clean({ tier: i }), day(at)).record;
    seen.push([r.stabilityDays, r.masteryStage]);
    assert.equal(Date.parse(r.nextReviewDate), dayStart(day(at + r.stabilityDays)));
    at += r.stabilityDays;
  }
  assert.deepEqual(seen, [[1, 1], [4, 2], [11, 3], [28, 4]]);
  assert.equal(r.difficulty, 4.6);
  assert.equal(statusOf(r), 'mastered');
});

test('moeilijke items groeien langzamer, en het interval blijft binnen een jaar', () => {
  const at = (difficulty, stabilityDays = 11) => play({ ...newRecord(now), difficulty, stabilityDays }, [CLEAN, now]).stabilityDays;
  assert.ok(at(10) < at(5) && at(5) < at(1));
  assert.ok(at(10) > 11);
  assert.equal(at(1, 300), 365);
});

test('moeite: hint, twee keer traag, lang nadenken of een tweede kans', () => {
  assert.equal(classify(CLEAN), 'clean');
  assert.equal(classify(clean({ slowAudioReplays: 1 })), 'clean');
  for (const x of [{ hintsUsed: 1 }, { slowAudioReplays: 2 }, { wrongAttemptsInTurn: 1 }, { responseTimeMs: 20000 }]) assert.equal(classify(clean(x)), 'friction');
  assert.equal(classify(clean({ mode: 'typing', length: 60, responseTimeMs: 90000 })), 'clean', 'lange zin typen mag duren');
  assert.equal(classify(clean({ responseTimeMs: 90000 })), 'friction', 'traag is nooit fout');
  assert.equal(classify(clean({ wrongAttemptsInTurn: 2 })), 'wrong');

  const r = { ...newRecord(now), stabilityDays: 11, masteryStage: 3 };
  const { record, outcome, stageUp } = gradeAttempt(r, hint, now);
  assert.deepEqual([outcome, record.stabilityDays, record.masteryStage, record.difficulty, stageUp], ['friction', 15, 3, 5.5, false]);
});

test('fout: interval terug naar 1 dag, niveau omlaag, en vandaag nog terug', () => {
  const r = { ...newRecord(now), stabilityDays: 28, masteryStage: 4 };
  const x = gradeAttempt(r, wrong, now).record;
  assert.deepEqual([x.stabilityDays, x.masteryStage, x.difficulty, x.totalLapses, x.consecutiveErrors, x.redo], [1, 3, 6, 1, 1, true]);
  assert.ok(isDue(x, now));
  assert.equal(isLearned(x), false);
  assert.equal(gradeAttempt(undefined, wrong, now).record.totalLapses, 0, 'een nieuw item kan niet terugvallen');
});

test('herkansing zet alleen de fout recht: morgen weer, zonder groei', () => {
  const missed = play({ ...newRecord(now), stabilityDays: 11, masteryStage: 3 }, [wrong, now]);
  const solved = gradeAttempt(missed, clean({ redemption: true }), now).record;
  assert.deepEqual([solved.redo, solved.stabilityDays, solved.masteryStage, solved.totalLapses], [false, 1, 2, 1]);
  assert.equal(Date.parse(solved.nextReviewDate), dayStart(now, 1));
  assert.equal(gradeAttempt(missed, { ...hint, redemption: true }, now).record.redo, true, 'met hint telt niet');
  assert.deepEqual(gradeAttempt(missed, CLEAN, now).record, solved, 'ook in een quiz later op de dag');
  const again = gradeAttempt(missed, { ...wrong, redemption: true }, now).record;
  assert.deepEqual([again.totalLapses, again.difficulty, again.masteryStage], [1, missed.difficulty, missed.masteryStage]);
  const tomorrow = gradeAttempt(missed, CLEAN, day(1)).record;
  assert.deepEqual([tomorrow.redo, tomorrow.stabilityDays, tomorrow.masteryStage], [false, 4, 3], 'niet rechtgezet: de volgende dag een gewone beurt');
});

test('te vroeg oefenen verandert interval en niveau niet', () => {
  const r = play(undefined, [CLEAN, now], [CLEAN, day(1)]);
  for (const x of [CLEAN, hint]) {
    const early = gradeAttempt(r, x, day(2)).record;
    assert.deepEqual([early.stabilityDays, early.masteryStage, early.nextReviewDate, early.difficulty], [r.stabilityDays, r.masteryStage, r.nextReviewDate, r.difficulty]);
  }
  assert.equal(gradeAttempt(r, wrong, day(2)).record.stabilityDays, 1, 'een fout telt altijd');
  const twice = play(undefined, [CLEAN, now], [CLEAN, now], [CLEAN, now]);
  assert.deepEqual([twice.stabilityDays, twice.masteryStage], [1, 1]);
});

test('struikelblok: ontstaat, wordt makkelijker en verdwijnt', () => {
  const r = { ...newRecord(now), stabilityDays: 11, masteryStage: 3 };
  const first = gradeAttempt(r, wrong, now);
  assert.equal(first.struggleStarted, false);
  const second = gradeAttempt(first.record, { ...wrong, redemption: true }, now);
  assert.ok(second.struggleStarted && second.record.isStruggle);
  assert.equal(statusOf(second.record), 'struggle');
  assert.equal(presentStage(second.record), second.record.masteryStage - 1);

  let x = gradeAttempt(second.record, clean({ redemption: true }), now).record;
  const micro = clean({ micro: true, tier: 1 });
  x = play(x, [micro, now]);
  assert.ok(x.isStruggle);
  const last = gradeAttempt(x, micro, now);
  assert.ok(last.struggleCleared && !last.record.isStruggle);
  assert.equal(last.record.stabilityDays, 1, 'een korte training laat het interval met rust');

  const spread = play(undefined, [wrong, day(0)], [CLEAN, day(1)], [wrong, day(5)], [CLEAN, day(6)]);
  assert.equal(spread.isStruggle, false);
  assert.ok(gradeAttempt(spread, wrong, day(10)).struggleStarted, 'drie van de laatste vijf');
});

test('struikelblok: een makkelijkere vorm verhoogt het niveau niet', () => {
  const r = { ...newRecord(now), stabilityDays: 10, masteryStage: 3, isStruggle: true };
  const x = gradeAttempt(r, clean({ tier: presentStage(r) }), now).record;
  assert.deepEqual([x.stabilityDays, x.masteryStage, x.cleanStreak], [14, 3, 1]);
});

test('sessie eindigt altijd, ook als alles fout gaat', () => {
  let run = startRun([{ id: 'a' }, { id: 'b' }]);
  let copies = 0;
  let turns = 0;
  for (; run.queue.length && turns < 50; turns++) {
    copies += run.queue[0].copy;
    run = advanceRun(run, { outcome: 'wrong', hintsUsed: 0 });
  }
  assert.deepEqual([run.done, copies, turns], [2, 2, 10]);

  const tiers = [];
  for (run = startRun([{ id: 'a' }]); run.queue.length;) {
    const t = run.queue[0];
    tiers.push([t.redemption, t.dropTiers, t.copy]);
    run = advanceRun(run, { outcome: 'friction', hintsUsed: 1, ...(t.redemption ? {} : { outcome: 'wrong' }) });
  }
  assert.deepEqual(tiers, [[false, 0, false], [true, 0, false], [true, 0, false], [true, 1, false], [true, 2, true]]);
});

test('losse flipcard: geen niveau, geen terugval', () => {
  const fresh = flipRecord(undefined, true, now);
  assert.deepEqual([fresh.masteryStage, fresh.stabilityDays, dayKey(fresh.nextReviewDate)], [0, 1, dayKey(day(1))]);
  const r = { ...newRecord(now), stabilityDays: 10, masteryStage: 2 };
  assert.equal(flipRecord(r, true, now).stabilityDays, 14);
  const unsure = flipRecord({ ...r, nextReviewDate: new Date(day(6)).toISOString() }, false, now);
  assert.deepEqual([unsure.stabilityDays, unsure.masteryStage, unsure.totalLapses, isDue(unsure, now)], [10, 2, 0, true]);
});
