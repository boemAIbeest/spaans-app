import test from 'node:test';
import assert from 'node:assert/strict';
import { dayStart, isDue, migrateItem, previewIntervals, schedule, statusOf } from '../src/lib/srs.js';
import { advanceQueue, buildDailySession, buildQuiz, interleave, introducedToday } from '../src/lib/session.js';
import { checkAnswer, normalise, sentenceTiles } from '../src/lib/text.js';
import { audioCandidates, browserVoice, eligibleVoices } from '../src/lib/voices.js';
import { globalStats, parseProgress, progress } from '../src/hooks/useProgress.js';
import { compareSpanish } from '../src/utils/spanishCompare.js';
import { readModules, readVoices } from '../scripts/lib/modules.js';

const now = new Date(2026, 0, 10, 15).getTime();
const day = (n) => new Date(2026, 0, 10 + n, 15).getTime();
const modules = readModules().map((m) => m.data);
const voices = readVoices();
const limits = { newCards: 10, newSentences: 5 };

test('SM-2: goed loopt 1, 3, 7 dagen en daarna maal de easeFactor', () => {
  let x;
  const intervals = [];
  for (let at = 0, i = 0; i < 5; i++) {
    x = schedule(x, 'good', day(at));
    intervals.push(x.intervalDays);
    assert.equal(Date.parse(x.nextReviewDate), dayStart(day(at + x.intervalDays)));
    at += x.intervalDays;
  }
  assert.deepEqual(intervals, [1, 3, 7, 18, 45]);
  assert.equal(x.repetitions, 5);
  assert.equal(x.easeFactor, 2.5);
});

test('SM-2: opnieuw, moeilijk en makkelijk', () => {
  const x = { ...schedule(undefined, 'good', now), repetitions: 3, intervalDays: 7, nextReviewDate: new Date(now).toISOString() };
  const again = schedule(x, 'again', now);
  assert.deepEqual([again.repetitions, again.intervalDays, again.lapses, again.easeFactor], [0, 1, 1, 2.5]);
  assert.ok(isDue(again, now));
  assert.equal(schedule(again, 'again', now).lapses, 1, 'nogmaals fout is geen nieuwe terugval');
  const [hard, good, easy] = ['hard', 'good', 'easy'].map((g) => schedule(x, g, now));
  assert.equal(hard.easeFactor, 2.35);
  assert.equal(easy.easeFactor, 2.65);
  assert.ok(hard.intervalDays < good.intervalDays && good.intervalDays < easy.intervalDays);
  let worst = x;
  for (let i = 0; i < 20; i++) worst = schedule(worst, 'hard', now);
  assert.equal(worst.easeFactor, 1.3);
});

test('SM-2: knoppen lopen altijd op, en de voorvertoning klopt met wat er gebeurt', () => {
  for (const reps of [0, 1, 2, 3, 6]) {
    for (const interval of [1, 4, 14, 60]) {
      const x = reps ? { repetitions: reps, intervalDays: interval, easeFactor: 1.3, lapses: 0, seen: 1, nextReviewDate: new Date(now).toISOString() } : undefined;
      const [h, g, e] = ['hard', 'good', 'easy'].map((k) => schedule(x, k, now).intervalDays);
      assert.ok(h <= g && g < e, `${reps}/${interval}: ${h} ${g} ${e}`);
    }
  }
  assert.deepEqual(previewIntervals(undefined, now), { again: '< 10 min', hard: '1 dag', good: '1 dag', easy: '4 dagen' });
});

test('SM-2: te vroeg oefenen schuift het schema niet op', () => {
  const x = schedule(undefined, 'easy', now);
  assert.equal(schedule(x, 'good', now).nextReviewDate, x.nextReviewDate);
  assert.equal(schedule(x, 'easy', day(1)).repetitions, 1);
  assert.equal(schedule(x, 'good', day(4)).repetitions, 2);
});

test('migratie: oude voortgang blijft behouden', () => {
  const old = { app: 'spaans-leren', version: 1, last: { slug: 'x', tab: 'woorden' }, activity: { '2026-01-09': 4 }, settings: { rate: 0.85 }, items: {
    'beg-01-w-001': { status: 'learned', box: 3, due: day(2), seen: 5, lapses: 1, updated: day(-5) },
    'beg-03-c-002': { status: 'difficult', box: 0, due: now, seen: 2, lapses: 2, updated: now },
    'beg-01-s-001': { status: 'learning', box: 0, due: day(1), seen: 1, lapses: 0, updated: now },
    kapot: { status: 'hack' },
  } };
  const p = parseProgress(old);
  assert.equal(p.version, 2);
  assert.deepEqual(Object.keys(p.items), ['beg-01-w-001', 'beg-03-c-002', 'beg-01-s-001']);
  const w = p.items['beg-01-w-001'];
  assert.deepEqual([w.repetitions, w.intervalDays, w.easeFactor, w.lapses, w.seen], [3, 7, 2.5, 1, 5]);
  assert.equal(Date.parse(w.nextReviewDate), day(2));
  assert.equal(Date.parse(w.lastReviewedDate), day(-5));
  assert.deepEqual(Object.values(p.items).map(statusOf), ['learned', 'difficult', 'learning']);
  assert.deepEqual(p.opened, ['beg-01', 'beg-03']);
  assert.equal(p.settings.rate, 0.85);
  assert.equal(p.settings.newCards, 10);
  assert.deepEqual(parseProgress(JSON.stringify(p)), p, 'tweede keer laden verandert niets');
});

test('dagelijkse training: daglimiet, geopende modules en afwisseling', () => {
  const s = buildDailySession(modules, {}, ['beg-01', 'beg-03'], limits, now);
  const count = (k) => s.tasks.filter((t) => t.kind === k).length;
  assert.equal(count('card'), 10);
  assert.equal(count('listen') + count('dialogue'), 5);
  assert.ok(count('listen') && count('dialogue') && count('produce'));
  assert.deepEqual([...new Set(s.tasks.map((t) => t.moduleId))].sort(), ['beg-01', 'beg-03']);
  for (const t of s.tasks.filter((x) => x.kind === 'produce'))
    assert.ok(s.tasks.findIndex((o) => o.id === t.sentence.id) < s.tasks.indexOf(t), 'spreken na luisteren');
  const firstTen = s.tasks.slice(0, 10).map((t) => t.kind);
  assert.ok(firstTen.every((k, i) => i === 0 || k !== firstTen[i - 1]), firstTen.join(' '));
  assert.equal(new Set(s.tasks.map((t) => t.id)).size, s.tasks.length);
});

test('dagelijkse training: herhalingen tellen niet mee voor de limiet, nieuwe van vandaag wel', () => {
  const items = {};
  for (let i = 1; i <= 8; i++) items[`beg-01-w-00${i}`] = schedule(undefined, 'good', now);
  items['beg-02-c-001'] = schedule(undefined, 'good', day(-3));
  items['beg-02-s-001:p'] = schedule(undefined, 'good', day(-3));
  assert.deepEqual(introducedToday(items, now), { cards: 8, sentences: 0 });
  const s = buildDailySession(modules, items, ['beg-01'], limits, now);
  assert.equal(s.dueCount, 2);
  assert.equal(s.tasks.filter((t) => t.kind === 'card').length, 1 + 2);
  const off = buildDailySession(modules, items, ['beg-01'], { newCards: 0, newSentences: 0 }, now);
  assert.equal(off.newCount, 0);
  assert.equal(off.tasks.length, 2);
});

test('interleave raakt nooit een taak kwijt', () => {
  const tasks = buildDailySession(modules, {}, modules.map((m) => m.moduleId), { newCards: 100, newSentences: 100 }, now).tasks;
  assert.equal(interleave(tasks).length, tasks.length);
});

test('wachtrij: opnieuw komt drie plekken verderop terug, de rest is klaar', () => {
  assert.deepEqual(advanceQueue(['a', 'b', 'c', 'd', 'e'], 'again'), ['b', 'c', 'd', 'a', 'e']);
  assert.deepEqual(advanceQueue(['a', 'b'], 'again'), ['b', 'a']);
  for (const g of ['hard', 'good', 'easy']) assert.deepEqual(advanceQueue(['a', 'b'], g), ['b']);
});

test('getypte woorden: accent en lidwoord worden apart herkend', () => {
  assert.equal(checkAnswer(' La Cuenta ', ['la cuenta']), 'exact');
  assert.equal(checkAnswer('el jamon', ['el jamón']), 'accent');
  assert.equal(checkAnswer('el cuenta', ['la cuenta']), 'article');
  assert.equal(checkAnswer('el ano', ['el año']), 'wrong');
});

test('eigen zinnen: model, alternatief en verschil per woord', () => {
  const accepted = ['¿Me trae la carta, por favor?', 'La carta, por favor.'];
  assert.equal(compareSpanish('me trae la carta por favor', accepted).verdict, 'exact');
  assert.equal(compareSpanish('la carta por favor', accepted).text, accepted[1]);
  assert.equal(compareSpanish('Como estas', ['¿Cómo estás?']).verdict, 'accent');
  const d = compareSpanish('me trae el carta por favor', accepted);
  assert.equal(d.verdict, 'different');
  assert.deepEqual(d.words.filter((w) => w.status !== 'ok').map((w) => w.word), ['la']);
  for (const m of modules) for (const s of m.sentences) {
    const tiles = sentenceTiles(s, () => 0.999999); // schudt niets, dus de blokjes schuiven één plek op
    assert.equal(compareSpanish([tiles.at(-1), ...tiles.slice(0, -1)].join(' '), [s.es]).verdict, 'exact', s.id);
    assert.ok(tiles.length < 2 || compareSpanish(tiles.join(' '), [s.es]).verdict !== 'exact', `${s.id}: blokjes liggen al goed`);
    for (const alt of s.acceptedAlternatives) assert.notEqual(normalise(alt), normalise(s.es), `${s.id}: alternatief gelijk aan model`);
  }
});

test('stemmen: varianten, vaste stem en passend geslacht', () => {
  const s = modules[0].sentences.find((x) => x.es.startsWith('Encantada'));
  assert.equal(s.speakerGender, 'v');
  assert.ok(eligibleVoices(s, voices).every((v) => v.gender === 'v'));
  const c = audioCandidates(s, voices);
  assert.equal(c[0].path, s.audio);
  assert.ok(c.some((x) => x.path.endsWith('__es-f-valeria.mp3')));
  const line = { ...modules[0].dialogues[0].lines[0], fixedVoice: true };
  assert.deepEqual(audioCandidates(line, voices), [{ voiceId: line.voiceId, path: line.audio }]);
  const one = [{ lang: 'es-ES', name: 'Google español' }, { lang: 'nl-NL', name: 'Frank' }];
  const pitches = voices.map((v) => browserVoice(v, voices, one).pitch);
  assert.equal(new Set(pitches).size, 4);
  const two = [{ lang: 'es-ES', name: 'Microsoft Elvira' }, { lang: 'es-ES', name: 'Microsoft Alvaro' }];
  assert.equal(browserVoice(voices[1], voices, two).voice.name, 'Microsoft Alvaro');
  assert.equal(browserVoice(voices[0], voices, [{ lang: 'nl-NL', name: 'x' }]).voice, null);
});

test('elke module levert een geldige quiz met unieke antwoorden', () => {
  for (const data of modules) {
    for (let i = 0; i < 20; i++) {
      const quiz = buildQuiz(data);
      assert.ok(quiz.length >= 5, data.moduleId);
      for (const q of quiz.filter((x) => x.options)) {
        assert.equal(q.options.filter((o) => o === q.answer).length, 1);
        assert.equal(new Set(q.options).size, q.options.length);
        assert.ok(q.kind === 'article' || q.options.length === 4, `${data.moduleId} ${q.kind}`);
      }
    }
  }
});

test('back-up: heen en terug gelijk, rommel geweigerd, lijstknop is terug te draaien', () => {
  progress.grade('beg-01-w-001', 'good');
  const before = progress.get().items['beg-01-w-001'];
  assert.deepEqual(parseProgress(progress.exportJson()).items, progress.get().items);
  progress.toggleStatus('beg-01-w-001', 'difficult');
  assert.equal(statusOf(progress.get().items['beg-01-w-001']), 'difficult');
  progress.toggleStatus('beg-01-w-001', 'difficult');
  assert.deepEqual(progress.get().items['beg-01-w-001'], before);
  assert.throws(() => parseProgress('{"foo":1}'));
  assert.throws(() => parseProgress('geen json'));
});

test('reeks blijft staan als je vandaag nog niet hebt geoefend', () => {
  const activity = { '2026-01-09': 3, '2026-01-08': 1, '2026-01-06': 5 };
  assert.equal(globalStats({ items: {}, activity }, now).streak, 2);
});
