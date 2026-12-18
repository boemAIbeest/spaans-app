import { buildDailySession, buildStruggleSession } from './session.js';
import { dayKey, statusOf } from './srs.js';
import { globalStats, moduleStats, trackedIds, TYPES } from '../hooks/useProgress.js';

/** Het ERK-niveau per leerniveau. De modules zelf hebben geen eigen niveau. */
export const LEVEL_TAG = { beginner: 'A1' };

/** Na zoveel dagen zonder back-up waarschuwt de bovenbalk. */
export const BACKUP_WARN_DAYS = 14;

const DAY = 86400000;

/** Voortgang van één module: geleerd, beheerst en struikelblokken, plus een fractie voor de ring. */
export function moduleProgress(module, items) {
  const s = moduleStats(module, items);
  return { learned: s.learned, mastered: s.mastered, struggles: s.struggles, total: s.total, value: s.total ? s.learned / s.total : 0 };
}

/** Verdeling over nieuw, aan het leren, beheerst en struikelblok, volgens statusOf. */
export function masteryOf(modules, items) {
  const out = { new: 0, learning: 0, mastered: 0, struggle: 0, total: 0 };
  for (const m of modules) for (const t of TYPES) for (const id of trackedIds(m, t)) { out[statusOf(items[id])]++; out.total++; }
  return out;
}

/** Activiteit per dag, oudste eerst. Elke dag: { key, date, n }. */
export function activityDays(activity, now, days = 30) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    return { key: dayKey(d), date: d, n: activity[dayKey(d)] ?? 0 };
  });
}

/** Hoe vers de laatste back-up is. `null` als er nog niets te bewaren valt. */
export function backupStatus(lastBackupAt, hasProgress, now) {
  const at = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
  if (Number.isNaN(at)) return hasProgress ? { days: null, warn: true, text: 'Nog geen back-up' } : null;
  const days = Math.max(0, Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY));
  const text = days === 0 ? 'Back-up vandaag' : days === 1 ? 'Back-up gisteren' : `Back-up ${days} dagen geleden`;
  return { days, warn: days > BACKUP_WARN_DAYS, text };
}

/**
 * Alles wat het dashboard laat zien, in één keer berekend.
 * `modules`: de geladen, ontgrendelde modules.
 */
export function dashboardStats(state, modules, now) {
  const { items = {}, activity = {}, opened = [], settings = {} } = state;
  const daily = buildDailySession(modules, items, settings, now, opened);
  const struggle = buildStruggleSession(modules, items, now);
  const global = globalStats({ items, activity }, now);
  const types = Object.fromEntries(TYPES.map((t) => [t, { learned: 0, total: 0 }]));
  for (const m of modules) {
    const s = moduleStats(m, items);
    for (const t of TYPES) { types[t].learned += s[t].learned; types[t].total += s[t].total; }
  }
  return {
    types,
    left: daily.tasks.length,
    estimatedMinutes: daily.estimatedMinutes,
    dueCount: daily.dueCount,
    dueLeft: daily.dueLeft,
    newCount: daily.newCount,
    today: global.today,
    streak: global.streak,
    struggles: { count: struggle.total, top2: struggle.tasks.slice(0, 2), estimatedMinutes: struggle.estimatedMinutes },
    mastery: masteryOf(modules, items),
    modules: Object.fromEntries(modules.map((m) => [m.moduleId, moduleProgress(m, items)])),
  };
}
