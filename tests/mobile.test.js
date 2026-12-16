import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSpanish, numberToSpanish } from '../src/utils/spanishCompare.js';
import { resolveAssetPath } from '../src/utils/paths.js';
import { joinResults } from '../src/hooks/useSpeechRecognition.js';
import { recordingType } from '../src/hooks/useVoiceRecorder.js';
import { mergeProgress, parseProgress, reconcile } from '../src/hooks/useProgress.js';
import { readModules } from '../scripts/lib/modules.js';

const score = (said, ...accepted) => compareSpanish(said, accepted).score;

test('paden worden relatief, hoe ze ook geschreven zijn', () => {
  for (const p of ['/audio/a.mp3', 'audio/a.mp3', './audio/a.mp3']) assert.equal(resolveAssetPath(p), './audio/a.mp3');
  for (const p of ['https://x.nl/a.mp3', 'blob:abc', 'data:audio/wav;base64,AA']) assert.equal(resolveAssetPath(p), p);
});

test('spraak: hoofdletters, leestekens en accenten kosten geen punten', () => {
  assert.equal(score('hola como estas', '¡Hola! ¿Cómo estás?'), 100);
  assert.equal(compareSpanish('Hola, ¿cómo estás?', ['¡Hola! ¿Cómo estás?']).verdict, 'exact');
  assert.equal(compareSpanish('hola como estas', ['¡Hola! ¿Cómo estás?']).verdict, 'accent');
});

test('spraak: cijfers en uitgeschreven getallen zijn hetzelfde', () => {
  assert.equal(numberToSpanish(32), 'treinta y dos');
  assert.equal(numberToSpanish(1999), 'mil novecientos noventa y nueve');
  for (const [said, text] of [
    ['una mesa para 2 por favor', 'Una mesa para dos, por favor.'],
    ['1 mesa para 2', 'Una mesa para dos.'],
    ['tengo 32 años', 'Tengo treinta y dos años.'],
    ['tengo treinta y dos años', 'Tengo 32 años.'],
    ['tengo 21 años', 'Tengo veintiún años.'],
    ['son las 8:30', 'Son las ocho y media.'],
    ['son las 8:50', 'Son las nueve menos diez.'],
    ['son las 2:15', 'Son las dos y cuarto.'],
    ['es la 1:00', 'Es la una.'],
    ['cuesta 5 €', 'Cuesta cinco euros.'],
    ['cuesta €5', 'Cuesta cinco euros.'],
    ['200 personas', 'Doscientas personas.'],
    ['mi número es 612', 'Mi número es seis uno dos.'],
    ['buenos días Sra. López', 'Buenos días, señora López.'],
  ]) assert.equal(score(said, text), 100, `${said} / ${text}`);
  assert.ok(score('una mesa para 3', 'Una mesa para dos.') < 100);
});

test('spraak: per woord goed, anders of gemist, en het best passende antwoord telt', () => {
  const r = compareSpanish('me trae el carta favor', ['¿Me trae la carta, por favor?']);
  assert.deepEqual(r.words.map((w) => w.status), ['ok', 'ok', 'different', 'ok', 'missing', 'ok']);
  assert.equal(r.words[2].heard, 'el');
  assert.ok(r.score > 50 && r.score < 100);
  assert.ok(score('hablo español', 'Habla español.') < 100, 'een andere werkwoordsvorm is niet goed');
  assert.ok(score('tengo ano', 'Tengo año') < 100, 'ñ en n zijn verschillende letters');
  assert.deepEqual(compareSpanish('hola hola Marta', ['Hola, Marta']).extra, ['hola']);
  assert.equal(compareSpanish('la carta por favor', ['¿Me trae la carta?', 'La carta, por favor.']).text, 'La carta, por favor.');
  assert.equal(score('', 'Hola'), 0);
});

test('spraak: namen mogen anders gespeld zijn', () => {
  assert.equal(score('me llamo Tomás de Vries', 'Me llamo Thomas de Vries.'), 100);
  assert.equal(score('soy de Rotterdam', 'Soy de Róterdam.'), 100);
});

test('spraak: elk antwoord in de app is met zichzelf 100%', () => {
  for (const { data } of readModules()) {
    const texts = [...data.sentences.flatMap((s) => [s.es, ...(s.acceptedAlternatives ?? [])]), ...(data.dialogues ?? []).flatMap((d) => d.lines.map((l) => l.es))];
    for (const t of texts) assert.equal(score(t.toLowerCase(), t), 100, t);
  }
});

test('spraak: dubbele deelresultaten van Android worden één zin', () => {
  assert.equal(joinResults(['hola', 'hola me', 'hola me llamo']), 'hola me llamo');
  assert.equal(joinResults(['hola', ' me llamo Ana']), 'hola me llamo Ana');
  assert.equal(joinResults([]), '');
});

test('opnemen: mp4 op iPhone, webm op Android', () => {
  assert.match(recordingType(() => true, 'Apple Computer, Inc.'), /^audio\/mp4/);
  assert.match(recordingType(() => true, 'Google Inc.'), /^audio\/webm/);
  assert.equal(recordingType((t) => t === 'audio/mp4', 'Google Inc.'), 'audio/mp4');
  assert.equal(recordingType(() => false), undefined);
});

test('opslag: twee standen samenvoegen verliest niets', () => {
  const make = (items, activity, opened) => parseProgress({ app: 'spaans-leren', version: 2, items, activity, opened });
  const item = (reps, date) => ({ repetitions: reps, intervalDays: 1, easeFactor: 2.5, lapses: 0, lastReviewedDate: date, nextReviewDate: date, firstSeenDate: date, lastGrade: 'good' });
  const early = '2026-01-01T10:00:00.000Z';
  const late = '2026-01-05T10:00:00.000Z';
  const merged = mergeProgress(
    make({ a: item(1, early), b: item(2, late) }, { '2026-01-05': 3 }, ['x']),
    make({ a: item(4, late), c: item(1, early) }, { '2026-01-01': 7, '2026-01-05': 1 }, ['y']),
  );
  assert.equal(merged.items.a.repetitions, 4);
  assert.deepEqual(Object.keys(merged.items).sort(), ['a', 'b', 'c']);
  assert.deepEqual(merged.activity, { '2026-01-01': 7, '2026-01-05': 3 });
});

test('opslag: gewiste localStorage wint nooit van IndexedDB', () => {
  const full = { state: { items: { a: {} }, activity: {}, opened: [], last: null }, savedAt: 0 }; // gemigreerd, nog zonder tijdstempel
  const blank = { state: { items: {}, activity: {}, opened: [], last: null }, savedAt: 0 };
  assert.deepEqual(reconcile({ ...blank, touched: false, mirrored: false }, full, 9), { state: full.state, savedAt: 9 });
  assert.ok(reconcile({ ...blank, savedAt: 8, touched: true, mirrored: false }, full, 9).state.items.a, 'ook als je al klikte');
  assert.equal(reconcile({ ...blank, savedAt: 5, touched: false, mirrored: true }, { ...full, savedAt: 4 }, 9).state, blank.state, 'nieuwste wint');
  assert.equal(reconcile({ ...full, touched: false, mirrored: true }, null, 9).savedAt, 9);
});
