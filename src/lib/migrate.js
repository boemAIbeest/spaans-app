import { HISTORY, MAX_INTERVAL, MAX_STAGE, START_DIFFICULTY } from './srs.js';

// Zet opgeslagen voortgang om naar het huidige formaat (3). Puur, getest in tests/progress.test.js.
// 1 = doosjes (status/box/due), 2 = SM-2 (repetitions/easeFactor), 3 = leermotor (masteryStage/stabilityDays).

const V1_INTERVALS = [0, 1, 3, 7, 14, 30, 60];
const number = (x, fallback) => (Number.isFinite(x) ? x : fallback);
const count = (x, fallback = 0) => Math.max(0, Math.round(number(x, fallback)));
const between = (x, min, max) => Math.min(max, Math.max(min, x));
const date = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? x : null);
const iso = (ms) => new Date(ms).toISOString();
const round1 = (x) => Math.round(x * 10) / 10;

function fromV1(x) {
  if (!['learning', 'difficult', 'learned'].includes(x.status)) return null;
  const learned = x.status === 'learned';
  const box = between(Math.round(number(x.box, 0)), 1, 6);
  const updated = number(x.updated, 0);
  return {
    repetitions: learned ? box : 0,
    intervalDays: learned ? V1_INTERVALS[box] : 1,
    nextReviewDate: iso(number(x.due, updated)),
    lastReviewedDate: updated ? iso(updated) : null,
    lapses: x.lapses,
    seen: Math.max(1, count(x.seen, 1)),
    firstSeenDate: null, // onbekend in het oude formaat, telt dus niet mee voor de daglimiet van vandaag
    lastGrade: x.status === 'difficult' ? 'again' : null,
  };
}

const stageFor = (days) => (days < 1 ? 0 : days < 4 ? 1 : days < 11 ? 2 : days < 28 ? 3 : MAX_STAGE);

/**
 * Het oude oordeel gaf je zelf. Daarom begint begrijpen op hoogstens niveau 2 en spreken op hoogstens 3:
 * niveau 4 moet je verdienen. Interval en herhaaldatum blijven gelijk.
 */
function fromV2(x, spoken) {
  const known = number(x.repetitions, 0) > 0;
  const days = known ? between(number(x.intervalDays, 1), 1, MAX_INTERVAL) : 0;
  const lapses = count(x.lapses);
  const again = x.lastGrade === 'again';
  const ease = number(x.easeFactor, 2.5);
  return {
    difficulty: round1(between(START_DIFFICULTY + ((2.5 - ease) * 25) / 6 + Math.min(2, lapses / 2), 1, 10)),
    stabilityDays: days,
    masteryStage: !known ? 0 : spoken ? between(stageFor(days), 2, 3) : Math.min(2, stageFor(days)),
    consecutiveErrors: again ? 1 : 0,
    cleanStreak: 0,
    totalLapses: lapses,
    isStruggle: again && lapses >= 2,
    redo: false,
    history: [],
    nextReviewDate: x.nextReviewDate,
    lastReviewedDate: date(x.lastReviewedDate),
    firstSeenDate: date(x.firstSeenDate),
    seen: count(x.seen),
  };
}

function cleanV3(x) {
  return {
    difficulty: round1(between(number(x.difficulty, START_DIFFICULTY), 1, 10)),
    stabilityDays: between(number(x.stabilityDays, 0), 0, MAX_INTERVAL),
    masteryStage: between(count(x.masteryStage), 0, MAX_STAGE),
    consecutiveErrors: count(x.consecutiveErrors),
    cleanStreak: count(x.cleanStreak),
    totalLapses: count(x.totalLapses),
    isStruggle: x.isStruggle === true,
    redo: x.redo === true,
    history: (Array.isArray(x.history) ? x.history : [])
      .filter((h) => h && date(h.at) && ['clean', 'friction', 'wrong'].includes(h.outcome))
      .map((h) => ({ at: h.at, outcome: h.outcome, stage: between(count(h.stage), 0, MAX_STAGE) })).slice(-HISTORY),
    nextReviewDate: x.nextReviewDate,
    lastReviewedDate: date(x.lastReviewedDate),
    firstSeenDate: date(x.firstSeenDate),
    seen: count(x.seen),
  };
}

/** Zet één opgeslagen item om. `spoken`: het oude, aparte spreekschema van een zin. Geeft null bij onbruikbare data. */
export function migrateItem(x, spoken = false) {
  if (x === null || typeof x !== 'object') return null;
  if (!date(x.nextReviewDate)) {
    const old = fromV1(x);
    return old && fromV2(old, spoken);
  }
  return 'masteryStage' in x ? cleanV3(x) : fromV2(x, spoken);
}

const earliest = (...dates) => dates.filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
const latest = (...dates) => dates.filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

/** Begrijpen en spreken van een zin worden één record: hoogste niveau, kortste interval, vroegste herhaaldatum. */
function join(a, b) {
  const known = [a, b].map((x) => x.stabilityDays).filter((d) => d > 0);
  return {
    ...a,
    difficulty: Math.max(a.difficulty, b.difficulty),
    stabilityDays: known.length ? Math.min(...known) : 0,
    masteryStage: Math.max(a.masteryStage, b.masteryStage),
    consecutiveErrors: Math.max(a.consecutiveErrors, b.consecutiveErrors),
    totalLapses: a.totalLapses + b.totalLapses,
    isStruggle: a.isStruggle || b.isStruggle,
    nextReviewDate: earliest(a.nextReviewDate, b.nextReviewDate),
    lastReviewedDate: latest(a.lastReviewedDate, b.lastReviewedDate),
    firstSeenDate: earliest(a.firstSeenDate, b.firstSeenDate),
    seen: a.seen + b.seen,
  };
}

/** Zet alle items om en voegt `zin` en `zin:p` samen. */
export function migrateItems(raw) {
  const out = {};
  const spoken = [];
  for (const [id, x] of Object.entries(raw)) {
    const isSpoken = id.endsWith(':p');
    const item = migrateItem(x, isSpoken);
    if (!item) continue;
    if (isSpoken) spoken.push([id.slice(0, -2), item]); else out[id] = item;
  }
  for (const [id, item] of spoken) out[id] = out[id] ? join(out[id], item) : item;
  return out;
}
