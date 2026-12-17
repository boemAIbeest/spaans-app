import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTyped, normalise, sentenceTiles } from '../src/lib/text.js';
import { compareSpanish } from '../src/utils/spanishCompare.js';
import { readModules } from '../scripts/lib/modules.js';

const modules = readModules().map((m) => m.data);
const verdict = (...a) => checkTyped(...a).verdict;
const marked = (r) => r.diff.filter((d) => d.status !== 'ok').map((d) => [d.text, d.status, d.expected]);

test('hoofdletters en leestekens tellen niet mee', () => {
  assert.equal(verdict(' la CUENTA por favor ', ['La cuenta, por favor.']), 'correct');
  assert.equal(verdict('', ['hola']), 'wrong');
});

test('accent vergeten is goed, met precies dat woord gemarkeerd', () => {
  const r = checkTyped('¿Como estas tu, Marta?', ['¿Cómo estás tú, Marta?']);
  assert.equal(r.verdict, 'accent');
  assert.deepEqual(marked(r), [['Como', 'accent', 'Cómo'], ['estas', 'accent', 'estás'], ['tu', 'accent', 'tú']]);
  assert.match(r.message, /cómo, niet como/);
  const n = checkTyped('tengo veinte anos', ['Tengo veinte años.']);
  assert.equal(n.verdict, 'accent');
  assert.deepEqual(marked(n), [['anos', 'accent', 'años']]);
});

test('lidwoord en typefout krijgen een tweede kans, een ander woord niet', () => {
  assert.equal(verdict('el cuenta', ['la cuenta']), 'almost');
  assert.equal(verdict('cuenta', ['la cuenta']), 'almost');
  assert.equal(verdict('la cuneta', ['la cuenta']), 'almost');
  assert.equal(verdict('la cueta', ['la cuenta']), 'almost');
  assert.equal(verdict('la mesa', ['la cuenta']), 'wrong');
  assert.equal(verdict('el cueta', ['la cuenta']), 'wrong', 'twee missers');
  assert.equal(verdict('no', ['sí']), 'wrong');
  assert.equal(verdict('dos', ['los']), 'wrong');
});

test('een andere uitgang of werkwoordsvorm is een fout, geen typefout', () => {
  for (const [given, target] of [['habla', 'hablo'], ['hables', 'hablas'], ['buena', 'bueno'], ['comen', 'coman'], ['yo vive en Madrid', 'Yo vivo en Madrid.']]) {
    const r = checkTyped(given, [target]);
    assert.deepEqual([r.verdict, /Let op de uitgang/.test(r.message)], ['wrong', true], `${given} / ${target}`);
  }
  for (const [given, target] of [['tienen', 'tiene'], ['hablar', 'habla'], ['esta', 'estás']]) {
    const r = checkTyped(given, [target]);
    assert.deepEqual([r.verdict, /werkwoordsvorm/.test(r.message)], ['wrong', true], `${given} / ${target}`);
  }
  for (const [given, target] of [['halbo', 'hablo'], ['habo', 'hablo'], ['habllo', 'hablo'], ['havlo', 'hablo'], ['buemo', 'bueno'], ['la mesa', 'el mesa']])
    assert.equal(verdict(given, [target]), 'almost', `${given} / ${target}`);
  assert.equal(verdict('hablo', ['habló']), 'accent');
});

test('voornaamwoord: mag weg of erbij als het past', () => {
  const live = ['Vivo en Madrid.'];
  assert.equal(verdict('yo vivo en Madrid', live, 'Ik woon in Madrid.'), 'correct');
  assert.equal(verdict('tú vivo en Madrid', live, 'Ik woon in Madrid.'), 'almost');
  assert.equal(verdict('soy Lucía', ['Yo soy Lucía.'], 'Ik ben Lucía.'), 'correct');
  assert.equal(verdict('él es alto', ['Ella es alto.'], 'Zij is lang.'), 'wrong');
  assert.equal(verdict('es para', ['Es para ella.'], 'Het is voor haar.'), 'almost');
  const accent = checkTyped('yo tambien vivo aqui', ['También vivo aquí.'], 'Ik woon hier ook.');
  assert.equal(accent.verdict, 'accent');
  assert.deepEqual(marked(accent).map(([t]) => t), ['tambien', 'aqui']);
  assert.equal(verdict('vivo en Madrid', ['Yo vivo en Madrid.']), 'almost', 'in een dictee hoor je het woord');
});

test('het best passende goede antwoord telt', () => {
  const r = checkTyped('soy carlo', ['Me llamo Carlos.', 'Soy Carlos.']);
  assert.deepEqual([r.verdict, r.expected], ['almost', 'Soy Carlos.']);
});

test('vrij spreken: model, alternatief en verschil per woord', () => {
  const accepted = ['¿Me trae la carta, por favor?', 'La carta, por favor.'];
  assert.equal(compareSpanish('la carta por favor', accepted).text, accepted[1]);
  assert.equal(compareSpanish('Como estas', ['¿Cómo estás?']).verdict, 'accent');
  assert.deepEqual(compareSpanish('me trae el carta por favor', accepted).words.filter((w) => w.status !== 'ok').map((w) => w.word), ['la']);
  for (const m of modules) for (const s of m.sentences) {
    const tiles = sentenceTiles(s, () => 0.999999); // schudt niets, dus de blokjes schuiven één plek op
    assert.equal(compareSpanish([tiles.at(-1), ...tiles.slice(0, -1)].join(' '), [s.es]).verdict, 'exact', s.id);
    for (const alt of s.acceptedAlternatives ?? []) assert.notEqual(normalise(alt), normalise(s.es), `${s.id}: alternatief gelijk aan model`);
  }
});
