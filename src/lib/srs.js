// Leermotor zonder zelfbeoordeling: de app leidt uit je antwoord af hoe goed iets zit. Zonder React of opslag.
// Getest in tests/srs.test.js.
//
// Per item: difficulty (1-10), stabilityDays (interval), masteryStage (0-4), consecutiveErrors, cleanStreak,
// totalLapses, isStruggle, redo (vandaag nog rechtzetten), history (laatste 5), nextReviewDate, lastReviewedDate,
// firstSeenDate (voor de daglimiet) en seen (aantal beurten).

export const START_DIFFICULTY = 5;
export const MAX_STAGE = 4;
export const MAX_INTERVAL = 365;
export const HISTORY = 5;
export const MAX_RESPONSE_MS = 25000;
const FRICTION = 1.4;
const SLOW_FACTOR = 2.5;

export function dayStart(now, offset = 0) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.getTime();
}

export function dayKey(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const iso = (ms) => new Date(ms).toISOString();
const round1 = (x) => Math.round(x * 10) / 10;
const harder = (d, step) => round1(Math.min(10, Math.max(1, d + step)));
const isToday = (date, now) => !!date && dayKey(date) === dayKey(now);

export const newRecord = (now) => ({
  difficulty: START_DIFFICULTY, stabilityDays: 0, masteryStage: 0, consecutiveErrors: 0, cleanStreak: 0, totalLapses: 0,
  isStruggle: false, redo: false, history: [], nextReviewDate: iso(now), lastReviewedDate: null, firstSeenDate: iso(now), seen: 0,
});

/** Aan de beurt = de herhaaldatum valt vandaag of eerder. */
export const isDue = (record, now) => !!record && Date.parse(record.nextReviewDate) < dayStart(now, 1);

/** Beheerst = minstens één keer vlot zelf getypt (niveau 4). */
export function statusOf(record) {
  if (!record) return 'new';
  if (record.isStruggle) return 'struggle';
  return record.masteryStage >= MAX_STAGE ? 'mastered' : 'learning';
}

/** Geleerd = minstens één keer vlot goed, en geen struikelblok of openstaande fout. */
export const isLearned = (record) => !!record && record.masteryStage >= 1 && !record.isStruggle && !record.redo;

/** Niveau van de oefening: bij een struikelblok een trede makkelijker. */
export const presentStage = (record) => (record ? Math.max(0, record.masteryStage - (record.isStruggle ? 1 : 0)) : 0);

/** Zo lang mag een antwoord normaal duren. `length`: tekens, en bij blokjes het aantal blokjes. */
export function expectedMs(mode, length) {
  if (mode === 'tiles') return 3000 + 1600 * length;
  return mode === 'typing' ? 3000 + 450 * length : 4000 + 50 * length;
}

/** clean = vlot goed, friction = goed met moeite, wrong = fout. Alleen traag zijn is nooit fout. */
export function classify(a) {
  if (!a.isCorrect || a.wrongAttemptsInTurn > 1) return 'wrong';
  const slow = Math.min(a.responseTimeMs ?? 0, MAX_RESPONSE_MS) > SLOW_FACTOR * expectedMs(a.mode, a.length ?? 0);
  return a.wrongAttemptsInTurn > 0 || a.hintsUsed > 0 || a.slowAudioReplays > 1 || slow ? 'friction' : 'clean';
}

/** Volgend interval na een vlot antwoord: 1, 4, 11, 28, 69 dagen. Moeilijke items groeien langzamer. */
export function growInterval(days, difficulty) {
  if (days < 1) return 1;
  const growth = (1.4 * days + 1.6) * (1 - 0.08 * (difficulty - START_DIFFICULTY));
  return Math.min(MAX_INTERVAL, Math.max(days + 1, Math.round(days + growth)));
}
const stretch = (days) => Math.min(MAX_INTERVAL, Math.max(1, Math.round(days * FRICTION)));

const remember = (record, outcome, stage, now) => [...record.history, { at: iso(now), outcome, stage }].slice(-HISTORY);

/**
 * Verwerkt één beurt. Interval en niveau stijgen alleen als het item nieuw of aan de beurt is: vijf keer
 * goed op één dag is geen vijf weken onthouden. Een herkansing zet alleen de fout van vandaag recht.
 */
export function gradeAttempt(record, attempt, now) {
  const prev = record ?? newRecord(now);
  const outcome = classify(attempt);
  const tier = attempt.tier ?? prev.masteryStage;
  const redeeming = prev.redo && (!!attempt.redemption || isToday(prev.lastReviewedDate, now));
  const counts = !redeeming && !attempt.micro && (!record || isDue(prev, now));
  const next = { ...prev, seen: prev.seen + 1, lastReviewedDate: iso(now), firstSeenDate: prev.firstSeenDate };
  const plan = (days) => { next.stabilityDays = days; next.nextReviewDate = iso(dayStart(now, days)); };

  if (redeeming && outcome !== 'wrong') {
    // Met een hint goed is nog niet rechtgezet.
    if (!attempt.hintsUsed) { next.redo = false; next.nextReviewDate = iso(dayStart(now, 1)); }
    next.cleanStreak = outcome === 'clean' ? prev.cleanStreak + 1 : 0;
    if (next.cleanStreak >= 3) next.isStruggle = false;
    return { record: next, outcome, struggleStarted: false, struggleCleared: prev.isStruggle && !next.isStruggle, stageUp: false };
  }

  next.history = remember(prev, outcome, tier, now);
  if (outcome === 'wrong') {
    next.consecutiveErrors = prev.consecutiveErrors + 1;
    next.cleanStreak = 0;
    if (!redeeming) {
      if (prev.stabilityDays > 0 && !prev.redo) next.totalLapses = prev.totalLapses + 1;
      next.difficulty = harder(prev.difficulty, 1);
      next.masteryStage = Math.max(0, prev.masteryStage - 1);
      next.stabilityDays = 1;
    }
    next.redo = true;
    next.nextReviewDate = iso(now); // blijft vandaag staan, ook als je de sessie afbreekt
  } else {
    next.consecutiveErrors = 0;
    next.cleanStreak = outcome === 'clean' ? prev.cleanStreak + 1 : 0;
    if (counts) {
      next.redo = false;
      if (outcome === 'friction') {
        plan(stretch(prev.stabilityDays));
        next.difficulty = harder(prev.difficulty, 0.5);
      } else if (tier < prev.masteryStage) {
        plan(stretch(prev.stabilityDays)); // makkelijkere vorm dan je aankunt: geen bewijs voor een hoger niveau
      } else {
        plan(growInterval(prev.stabilityDays, prev.difficulty));
        next.difficulty = harder(prev.difficulty, -0.1);
        next.masteryStage = Math.min(MAX_STAGE, prev.masteryStage + 1);
      }
    }
  }

  if (outcome === 'wrong' && (next.consecutiveErrors >= 2 || next.history.filter((h) => h.outcome === 'wrong').length >= 3)) next.isStruggle = true;
  if (next.cleanStreak >= 3) next.isStruggle = false;
  return {
    record: next, outcome,
    struggleStarted: next.isStruggle && !prev.isStruggle,
    struggleCleared: !next.isStruggle && prev.isStruggle,
    stageUp: next.masteryStage > prev.masteryStage,
  };
}

/** Losse flipcard: 'Ik wist dit' of 'Nog oefenen'. Dat zeg je zelf, dus het niveau verandert er nooit door. */
export function flipRecord(record, known, now) {
  const prev = record ?? newRecord(now);
  const next = { ...prev, seen: prev.seen + 1, lastReviewedDate: iso(now) };
  if (!known) return { ...next, nextReviewDate: iso(now) };
  if (prev.redo || (record && !isDue(prev, now))) return next;
  const days = stretch(prev.stabilityDays);
  return { ...next, stabilityDays: days, nextReviewDate: iso(dayStart(now, days)) };
}

export function formatInterval(days) {
  if (days < 30) return `${days} ${days === 1 ? 'dag' : 'dagen'}`;
  if (days < 360) return `${(days / 30.4).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} mnd`;
  return `${(days / 365).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} jaar`;
}
