import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, gradeAttempt } from '../src/lib/srs.js';
import { activityDays, backupStatus, dashboardStats, LEVEL_TAG, masteryOf, moduleProgress } from '../src/lib/stats.js';
import { readModules } from '../scripts/lib/modules.js';

const now = new Date(2026, 0, 10, 15).getTime();
const day = (n) => new Date(2026, 0, 10 + n, 15).getTime();
const modules = readModules().map((m) => m.data).slice(0, 2);
const settings = { newCards: 10, newSentences: 5 };
const good = { isCorrect: true, wrongAttemptsInTurn: 0, hintsUsed: 0, slowAudioReplays: 0, responseTimeMs: 2000, length: 10, mode: 'choice', tier: 4 };
const fresh = () => ({ items: {}, activity: {}, opened: [], settings });

test('nieuwe gebruiker: alles nieuw, geen reeks, geen struikelblokken', () => {
  const s = dashboardStats(fresh(), modules, now);
  assert.equal(s.streak, 0);
  assert.equal(s.dueCount, 0);
  assert.equal(s.newCount, 15);
  assert.ok(s.estimatedMinutes >= 1);
  assert.deepEqual({ count: s.struggles.count, top2: s.struggles.top2 }, { count: 0, top2: [] });
  assert.equal(s.mastery.new, s.mastery.total);
  assert.equal(s.mastery.total, Object.values(s.modules).reduce((n, m) => n + m.total, 0));
  assert.ok(Object.values(s.modules).every((m) => m.learned === 0 && m.value === 0));
});

test('met voortgang: herhalingen, struikelblokken, verdeling en reeks', () => {
  const [w0, w1, w2, w3] = modules[0].words.map((w) => w.id);
  const learning = gradeAttempt(undefined, good, day(-3)).record;
  const items = {
    [w0]: learning,
    [w1]: { ...learning, masteryStage: 4 },
    [w2]: { ...learning, isStruggle: true, consecutiveErrors: 3 },
    [w3]: { ...learning, isStruggle: true, consecutiveErrors: 1 },
  };
  const activity = { [dayKey(day(-2))]: 4, [dayKey(day(-1))]: 6, [dayKey(now)]: 2 };
  const s = dashboardStats({ items, activity, opened: [modules[0].moduleId], settings }, modules, now);
  assert.equal(s.streak, 3);
  assert.equal(s.today, 2);
  assert.ok(s.dueCount >= 1);
  assert.equal(s.struggles.count, 2);
  assert.equal(s.struggles.top2.length, 2);
  assert.deepEqual(new Set(s.struggles.top2.map((t) => t.id)), new Set([w2, w3]));
  assert.deepEqual([s.mastery.learning, s.mastery.mastered, s.mastery.struggle], [1, 1, 2]);
  assert.equal(s.mastery.new + 4, s.mastery.total);
  assert.equal(s.modules[modules[0].moduleId].learned, 2);
  assert.equal(s.types.words.learned, 2);
  assert.deepEqual(masteryOf(modules, items), s.mastery);
  assert.equal(moduleProgress(modules[1], items).learned, 0);
});

test('activiteit per dag: oudste eerst, vandaag als laatste', () => {
  const days = activityDays({ [dayKey(now)]: 3 }, now, 30);
  assert.equal(days.length, 30);
  assert.equal(days.at(-1).key, dayKey(now));
  assert.equal(days.at(-1).n, 3);
  assert.equal(days[0].key, dayKey(day(-29)));
});

test('back-upstatus', () => {
  assert.equal(backupStatus(null, false, now), null);
  assert.deepEqual(backupStatus(null, true, now), { days: null, warn: true, text: 'Nog geen back-up' });
  assert.equal(backupStatus(new Date(day(0)).toISOString(), true, now).text, 'Back-up vandaag');
  assert.equal(backupStatus(new Date(day(-1)).toISOString(), true, now).text, 'Back-up gisteren');
  assert.deepEqual(backupStatus(new Date(day(-3)).toISOString(), true, now), { days: 3, warn: false, text: 'Back-up 3 dagen geleden' });
  assert.equal(backupStatus(new Date(day(-15)).toISOString(), true, now).warn, true);
  assert.equal(LEVEL_TAG.beginner, 'A1');
});
