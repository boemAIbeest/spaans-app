// Gespreide herhaling volgens SM-2 (zoals Anki), zonder React of opslag. Getest in tests/learning.test.js.
//
// Per item: repetitions, intervalDays, easeFactor, nextReviewDate, lastReviewedDate, lapses,
// plus seen (aantal beoordelingen), firstSeenDate (voor de daglimiet) en lastGrade (voor de filters).

export const GRADES = ['again', 'hard', 'good', 'easy'];
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
const GOOD_STEPS = [1, 3, 7];
const EASY_STEPS = [4, 7, 14];
const MAX_INTERVAL = 365;
const AGAIN_MS = 10 * 60 * 1000;
const DAY_MS = 86400000;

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
const ease = (x) => Math.max(MIN_EASE, Math.round(x * 100) / 100);
const clamp = (days) => Math.min(MAX_INTERVAL, Math.max(1, Math.round(days)));

/** Aan de beurt = de herhaaldatum valt vandaag of eerder. */
export const isDue = (item, now) => !!item && Date.parse(item.nextReviewDate) < dayStart(now, 1);

/** new | learning | difficult | learned: afgeleid uit het herhaalschema. */
export function statusOf(item) {
  if (!item) return 'new';
  if (item.lastGrade === 'again' || item.lastGrade === 'hard') return 'difficult';
  return item.repetitions > 0 ? 'learned' : 'learning';
}

/**
 * Verwerkt een beoordeling. Naast de vier knoppen bestaat 'seen': herkend in de quiz,
 * maar nog niet zelf geproduceerd. Dat telt niet als een herhaling.
 */
export function schedule(item, grade, now) {
  const prev = item ?? { repetitions: 0, intervalDays: 0, easeFactor: START_EASE, lapses: 0, seen: 0, firstSeenDate: iso(now), lastGrade: null };
  const next = { ...prev, seen: prev.seen + 1, lastReviewedDate: iso(now), lastGrade: grade };
  const plan = (days) => ({ ...next, intervalDays: days, nextReviewDate: iso(dayStart(now, days)) });
  const early = prev.repetitions > 0 && !isDue(prev, now);

  if (grade === 'again')
    return { ...next, repetitions: 0, intervalDays: 1, nextReviewDate: iso(now + AGAIN_MS), lapses: prev.lapses + (prev.repetitions > 0 ? 1 : 0) };

  if (grade === 'seen') {
    if (prev.repetitions > 0) return { ...next, lastGrade: prev.lastGrade };
    return { ...plan(1), lastGrade: statusOf(item) === 'difficult' ? prev.lastGrade : 'seen' };
  }

  if (grade === 'hard') {
    next.easeFactor = ease(prev.easeFactor - 0.15);
    return plan(early || prev.repetitions === 0 ? 1 : clamp(prev.intervalDays * 1.2));
  }

  // Extra oefenen vóór de herhaaldatum mag, maar schuift het schema niet op: anders lijkt
  // vijf keer op één dag goed hetzelfde als vijf weken onthouden.
  if (early) return next;

  // De eerste herhalingen volgen vaste stappen. Is het interval al langer (na 'makkelijk'), dan telt de easeFactor.
  const step = (steps, factor) => {
    const fixed = steps[prev.repetitions] ?? 0;
    if (prev.repetitions === 0) return fixed;
    return clamp(fixed > prev.intervalDays ? fixed : Math.max(prev.intervalDays * factor, prev.intervalDays + 1));
  };
  const good = step(GOOD_STEPS, prev.easeFactor);
  next.repetitions = prev.repetitions + 1;
  if (grade === 'good') return plan(good);
  next.easeFactor = ease(prev.easeFactor + 0.15);
  return plan(clamp(Math.max(step(EASY_STEPS, next.easeFactor * 1.3), good + 1)));
}

export function formatInterval(days) {
  if (days < 30) return `${days} ${days === 1 ? 'dag' : 'dagen'}`;
  if (days < 360) return `${(days / 30.4).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} mnd`;
  return `${(days / 365).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} jaar`;
}

/** Wat er met het item gebeurt per knop, voor de live voorvertoning. */
export function previewIntervals(item, now) {
  return Object.fromEntries(GRADES.map((g) => {
    if (g === 'again') return [g, '< 10 min'];
    const days = Math.round((Date.parse(schedule(item, g, now).nextReviewDate) - dayStart(now)) / DAY_MS);
    return [g, formatInterval(Math.max(1, days))];
  }));
}

const V1_INTERVALS = [0, 1, 3, 7, 14, 30, 60];
const number = (x, fallback) => (Number.isFinite(x) ? x : fallback);
const date = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? x : null);

/** Zet één opgeslagen item om naar SM-2. Herkent het oude formaat (status/box/due). Geeft null bij onbruikbare data. */
export function migrateItem(x) {
  if (x === null || typeof x !== 'object') return null;
  if (date(x.nextReviewDate)) {
    return {
      repetitions: Math.max(0, Math.round(number(x.repetitions, 0))),
      intervalDays: Math.min(MAX_INTERVAL, Math.max(0, number(x.intervalDays, 1))),
      easeFactor: ease(number(x.easeFactor, START_EASE)),
      nextReviewDate: x.nextReviewDate,
      lastReviewedDate: date(x.lastReviewedDate),
      lapses: Math.max(0, number(x.lapses, 0)),
      seen: Math.max(0, number(x.seen, 0)),
      firstSeenDate: date(x.firstSeenDate),
      lastGrade: [...GRADES, 'seen'].includes(x.lastGrade) ? x.lastGrade : null,
    };
  }
  if (!['learning', 'difficult', 'learned'].includes(x.status)) return null;
  const learned = x.status === 'learned';
  const box = Math.min(6, Math.max(0, Math.round(number(x.box, 0))));
  const updated = number(x.updated, 0);
  return {
    repetitions: learned ? Math.max(1, box) : 0,
    intervalDays: learned ? V1_INTERVALS[Math.max(1, box)] : 1,
    easeFactor: START_EASE,
    nextReviewDate: iso(number(x.due, updated)),
    lastReviewedDate: updated ? iso(updated) : null,
    lapses: Math.max(0, number(x.lapses, 0)),
    seen: Math.max(1, number(x.seen, 1)),
    firstSeenDate: null, // onbekend in het oude formaat, telt dus niet mee voor de daglimiet van vandaag
    lastGrade: learned ? 'good' : x.status === 'difficult' ? 'again' : 'seen',
  };
}
