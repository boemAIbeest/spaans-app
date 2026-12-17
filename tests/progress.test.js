import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateItem } from '../src/lib/migrate.js';
import { statusOf } from '../src/lib/srs.js';
import { absorbOld, globalStats, mergeProgress, moduleStats, parseProgress, progress, reconcile } from '../src/hooks/useProgress.js';
import { readModules } from '../scripts/lib/modules.js';

const now = new Date(2026, 0, 10, 15).getTime();
const iso = (n) => new Date(2026, 0, 10 + n, 15).toISOString();
const ms = (n) => Date.parse(iso(n));
const file = (version, items, more = {}) => ({ app: 'spaans-leren', version, items, ...more });
const sm2 = (x = {}) => ({ repetitions: 3, intervalDays: 7, easeFactor: 2.5, nextReviewDate: iso(2), lastReviewedDate: iso(-5), lapses: 0, seen: 3, firstSeenDate: iso(-20), lastGrade: 'good', ...x });
const clean = { isCorrect: true, wrongAttemptsInTurn: 0, hintsUsed: 0, slowAudioReplays: 0, responseTimeMs: 2000, length: 5, tier: 0, mode: 'choice', redemption: false, micro: false };

test('back-up versie 1 blijft bruikbaar', () => {
  const p = parseProgress(file(1, {
    'beg-01-w-001': { status: 'learned', box: 3, due: ms(2), seen: 5, lapses: 1, updated: ms(-5) },
    'beg-03-c-002': { status: 'difficult', box: 0, due: now, seen: 2, lapses: 2, updated: now },
    'beg-01-s-001': { status: 'learning', box: 0, due: ms(1), seen: 1, lapses: 0, updated: now },
    kapot: { status: 'hack' }, leeg: null,
  }, { last: { slug: 'x', tab: 'woorden' }, activity: { '2026-01-09': 4 }, settings: { rate: 0.85 } }));
  assert.equal(p.version, 3);
  assert.deepEqual(Object.keys(p.items), ['beg-01-w-001', 'beg-03-c-002', 'beg-01-s-001']);
  const w = p.items['beg-01-w-001'];
  assert.deepEqual([w.stabilityDays, w.masteryStage, w.difficulty, w.totalLapses, w.seen, w.nextReviewDate], [7, 2, 5.5, 1, 5, iso(2)]);
  assert.deepEqual(Object.values(p.items).map(statusOf), ['learning', 'struggle', 'learning']);
  assert.deepEqual([p.opened, p.settings.rate, p.settings.newCards, p.activity['2026-01-09']], [['beg-01', 'beg-03'], 0.85, 10, 4]);
});

test('back-up versie 2: datum en interval gelijk, niveau hoogstens 2, spreken hoogstens 3', () => {
  for (const [days, stage] of [[1, 1], [3, 1], [4, 2], [18, 2], [200, 2]]) {
    const x = migrateItem(sm2({ intervalDays: days }));
    assert.deepEqual([x.stabilityDays, x.masteryStage, x.nextReviewDate, x.firstSeenDate], [days, stage, iso(2), iso(-20)]);
  }
  assert.deepEqual([1, 18, 200].map((days) => migrateItem(sm2({ intervalDays: days }), true).masteryStage), [2, 3, 3]);
  const failed = migrateItem(sm2({ repetitions: 0, intervalDays: 1, easeFactor: 1.3, lapses: 3, lastGrade: 'again' }));
  assert.deepEqual([failed.stabilityDays, failed.masteryStage, failed.difficulty, failed.isStruggle, failed.consecutiveErrors], [0, 0, 10, true, 1]);
  assert.equal(migrateItem({ nextReviewDate: 'onzin' }), null);
});

test('begrijpen en spreken van een zin worden één record', () => {
  const p = parseProgress(file(2, {
    'beg-01-s-001:p': sm2({ intervalDays: 3, nextReviewDate: iso(1), lastReviewedDate: iso(-2), lapses: 2, seen: 4, easeFactor: 2.2, firstSeenDate: iso(-10) }),
    'beg-01-s-001': sm2({ intervalDays: 18, nextReviewDate: iso(6) }),
    'beg-01-s-002:p': sm2({ intervalDays: 18 }),
    'beg-01-s-003': sm2(), 'beg-01-s-003:p': sm2({ repetitions: 0, intervalDays: 1, lastGrade: 'again' }),
  }));
  assert.deepEqual(Object.keys(p.items).sort(), ['beg-01-s-001', 'beg-01-s-002', 'beg-01-s-003']);
  const x = p.items['beg-01-s-001'];
  assert.deepEqual([x.masteryStage, x.stabilityDays, x.nextReviewDate, x.lastReviewedDate, x.firstSeenDate, x.totalLapses, x.seen, x.difficulty], [2, 3, iso(1), iso(-2), iso(-20), 2, 7, 7.2]);
  assert.equal(p.items['beg-01-s-002'].masteryStage, 3);
  assert.equal(p.items['beg-01-s-003'].stabilityDays, 7, 'een niet geleerde kant bepaalt het interval niet');
});

test('versie 3: nog een keer inlezen verandert niets, nieuwere versies en rommel geweigerd', () => {
  const p = parseProgress(file(2, { 'beg-01-s-001': sm2(), 'beg-01-s-001:p': sm2(), 'beg-01-w-001': sm2({ lapses: 3, lastGrade: 'again' }) }));
  assert.deepEqual(parseProgress(JSON.stringify(p)), p);
  progress.replace(p);
  progress.attempt('beg-01-w-001', { ...clean, isCorrect: false });
  assert.deepEqual(parseProgress(progress.exportJson()), progress.get());
  assert.throws(() => parseProgress(file(4, {})), /nieuwere versie/);
  assert.throws(() => parseProgress('{"foo":1}'));
  assert.throws(() => parseProgress('geen json'));
});

test('beurt, flipcard en vrije oefening', () => {
  progress.clear();
  assert.deepEqual(progress.get().items, {});
  const r = progress.attempt('beg-01-w-001', clean);
  assert.deepEqual([r.outcome, r.stageUp, progress.get().items['beg-01-w-001']], ['clean', true, r.record]);
  progress.flip('beg-01-c-001', false);
  const before = progress.get().items;
  progress.practise();
  assert.equal(progress.get().items, before);
  assert.deepEqual(Object.values(progress.get().activity), [3]);
  const s = globalStats(progress.get());
  assert.deepEqual([s.learned, s.mastered, s.struggles, s.due, s.today, s.streak], [1, 0, 0, 1, 3, 1]);
  const m = moduleStats(readModules()[0].data, progress.get().items);
  assert.deepEqual([m.learned, m.mastered, m.struggles, m.total, m.words], [1, 0, 0, 107, { learned: 1, mastered: 0, struggles: 0, total: 36 }]);
});

test('twee standen samenvoegen verliest niets', () => {
  const make = (items, activity, opened) => parseProgress(file(2, items, { activity, opened }));
  const item = (days, date) => sm2({ intervalDays: days, lastReviewedDate: date });
  const merged = mergeProgress(
    make({ a: item(1, iso(-9)), b: item(2, iso(-5)) }, { '2026-01-05': 3 }, ['x']),
    make({ a: item(9, iso(-5)), c: item(1, iso(-9)) }, { '2026-01-01': 7, '2026-01-05': 1 }, ['y']),
  );
  assert.equal(merged.items.a.stabilityDays, 9);
  assert.deepEqual(Object.keys(merged.items).sort(), ['a', 'b', 'c']);
  assert.deepEqual(merged.activity, { '2026-01-01': 7, '2026-01-05': 3 });
});

test('gewiste localStorage wint nooit van IndexedDB', () => {
  const full = { state: { items: { a: {} }, activity: {}, opened: [], last: null }, savedAt: 0 };
  const blank = { state: { items: {}, activity: {}, opened: [], last: null }, savedAt: 0 };
  assert.deepEqual(reconcile({ ...blank, touched: false, mirrored: false }, full, 9), { state: full.state, savedAt: 9 });
  assert.ok(reconcile({ ...blank, savedAt: 8, touched: true, mirrored: false }, full, 9).state.items.a, 'ook als je al klikte');
  assert.equal(reconcile({ ...blank, savedAt: 5, touched: false, mirrored: true }, { ...full, savedAt: 4 }, 9).state, blank.state, 'nieuwste wint');
});

test('oude opslag telt één keer mee, en opnieuw als de vorige versie weer is gebruikt', () => {
  const state = (items) => parseProgress(file(2, items));
  const current = { state: state({ a: sm2({ lastReviewedDate: iso(-1) }) }), savedAt: 50, oldSavedAt: 20 };
  assert.equal(absorbOld(current, { state: state({ b: sm2() }), savedAt: 20 }, false), current);
  const back = absorbOld(current, { state: state({ a: sm2({ lastReviewedDate: iso(-9) }), b: sm2() }), savedAt: 30 }, false);
  assert.deepEqual([Object.keys(back.state.items).sort(), back.savedAt, back.oldSavedAt, back.state.items.a.lastReviewedDate], [['a', 'b'], 50, 30, iso(-1)]);
});

/** Nagebootste browser: localStorage en een minimale IndexedDB, met een logboek van alle schrijfacties. */
let lastDb = null;
function fakeBrowser(local, durable) {
  lastDb?.onclose?.(); // de app onthoudt de verbinding: verbreek die van de vorige test
  const writes = [];
  const store = (map, name) => ({ get: (k) => map.get(k), put: (v, k) => { writes.push([name, k]); map.set(k, v); } });
  const later = (f) => setTimeout(f, 0);
  const idb = store(durable, 'idb');
  const db = { transaction: () => {
    const tx = { objectStore: () => ({ get: (k) => ({ result: idb.get(k) }), put: (v, k) => { idb.put(v, k); return {}; } }) };
    later(() => tx.oncomplete());
    return tx;
  } };
  lastDb = db;
  globalThis.window = { addEventListener() {} };
  globalThis.localStorage = { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => store(local, 'ls').put(v, k) };
  globalThis.indexedDB = { open: () => { const req = { result: db }; later(() => req.onsuccess()); return req; } };
  return writes;
}

test('in de browser: omzetten, opslaan onder de nieuwe sleutel, oude sleutel onaangeroerd', async () => {
  const OLD = 'spaans-leren:progress';
  const raw = (items, savedAt) => JSON.stringify({ ...file(2, items, { settings: { rate: 0.7 } }), savedAt });
  const local = new Map([[OLD, raw({ 'beg-01-w-001': sm2() }, 100)]]);
  const durable = new Map([[OLD, raw({ 'beg-01-w-001': sm2(), 'beg-01-w-002': sm2() }, 200)]]);
  const before = [local.get(OLD), durable.get(OLD)];
  const writes = fakeBrowser(local, durable);
  const settle = () => new Promise((r) => { setTimeout(r, 30); });
  try {
    const first = await import('../src/hooks/useProgress.js?eerste');
    assert.equal(first.progress.get().settings.rate, 0.7, 'meteen leesbaar bij het opstarten');
    await first.progress.hydrate();
    first.progress.attempt('beg-01-w-003', clean);
    await settle();
    const saved = JSON.parse(durable.get(first.KEY));
    assert.deepEqual([saved.version, Object.keys(saved.items), saved.oldSavedAt], [3, ['beg-01-w-001', 'beg-01-w-002', 'beg-01-w-003'], 200]);
    assert.equal(local.get(first.KEY), durable.get(first.KEY));

    // Terug naar de vorige versie, daar oefenen, en dan weer deze versie.
    for (const m of [local, durable]) m.set(OLD, raw({ 'beg-01-w-009': sm2() }, 300));
    const second = await import('../src/hooks/useProgress.js?tweede');
    await second.progress.hydrate();
    assert.deepEqual(Object.keys(second.progress.get().items).sort(), ['beg-01-w-001', 'beg-01-w-002', 'beg-01-w-003', 'beg-01-w-009']);

    // Wissen blijft gewist: de reserve komt niet vanzelf terug.
    second.progress.clear();
    await settle();
    const third = await import('../src/hooks/useProgress.js?derde');
    await third.progress.hydrate();
    assert.deepEqual(third.progress.get().items, {});

    // localStorage kwijt: alles komt uit IndexedDB.
    third.progress.attempt('beg-01-w-004', clean);
    await settle();
    local.clear();
    const fourth = await import('../src/hooks/useProgress.js?vierde');
    await fourth.progress.hydrate();
    assert.deepEqual(Object.keys(fourth.progress.get().items), ['beg-01-w-004']);
    await settle();
    assert.ok(writes.length > 3 && writes.every(([, k]) => k === first.KEY), JSON.stringify(writes));
    assert.equal(before.every(Boolean), true);
  } finally {
    for (const k of ['window', 'localStorage', 'indexedDB']) delete globalThis[k];
  }
});

test('reeks blijft staan als je vandaag nog niet hebt geoefend', () => {
  const activity = { '2026-01-09': 3, '2026-01-08': 1, '2026-01-06': 5 };
  assert.equal(globalStats({ items: {}, activity }, now).streak, 2);
});

test('twee tabbladen: een oud tabblad overschrijft geen nieuwe voortgang', async () => {
  const local = new Map();
  const durable = new Map();
  fakeBrowser(local, durable); // addEventListener doet niets, net als in een bevroren tabblad
  const settle = () => new Promise((r) => { setTimeout(r, 30); });
  try {
    const a = await import('../src/hooks/useProgress.js?tabA');
    const b = await import('../src/hooks/useProgress.js?tabB');
    await Promise.all([a.progress.hydrate(), b.progress.hydrate()]);
    for (const n of [1, 2, 3]) a.progress.attempt(`beg-01-w-00${n}`, clean);
    b.progress.attempt('beg-01-w-004', clean);
    a.progress.practise();
    b.progress.set({ rate: 0.85 });
    await settle();
    for (const m of [local, durable]) {
      const saved = JSON.parse(m.get(a.KEY));
      assert.equal(Object.keys(saved.items).length, 4);
      assert.deepEqual([Object.values(saved.activity), saved.settings.rate], [[5], 0.85]);
    }
    // Gewist in het ene tabblad: het andere haalt de oude voortgang niet terug.
    a.progress.clear();
    b.progress.attempt('beg-01-w-005', clean);
    assert.deepEqual(Object.keys(b.progress.get().items), ['beg-01-w-005']);
  } finally {
    for (const k of ['window', 'localStorage', 'indexedDB']) delete globalThis[k];
  }
});
