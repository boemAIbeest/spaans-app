// Vergelijkt wat je zei of typte met het Spaanse antwoord, woord voor woord.
// Hoofdletters en leestekens tellen niet mee. Accenten en cijfers ('2' of 'dos') kosten geen punten,
// want spraakherkenning schrijft die op haar eigen manier op.

import { normalise, stripAccents } from '../lib/text.js';

const SMALL = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

export function numberToSpanish(n) {
  if (n < 30) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${SMALL[n % 10]}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return HUNDREDS[Math.floor(n / 100)] + (n % 100 ? ` ${numberToSpanish(n % 100)}` : '');
  if (n < 1e6) return `${n < 2000 ? '' : `${numberToSpanish(Math.floor(n / 1000))} `}mil${n % 1000 ? ` ${numberToSpanish(n % 1000)}` : ''}`;
  return String(n).split('').map((d) => SMALL[d]).join(' ');
}

const SHORT = { sr: 'señor', sra: 'señora', srta: 'señorita', dr: 'doctor', dra: 'doctora', ud: 'usted', uds: 'ustedes', vd: 'usted' };

/** 8:30 -> 'ocho y media'. Met `before` de andere manier: 8:50 -> 'nueve menos diez'. */
function timeToSpanish(h, m, before) {
  const hour = (x) => numberToSpanish(x > 12 ? x - 12 : x);
  if (m === 0) return hour(h);
  if (m === 30) return `${hour(h)} y media`;
  if (m > 30 && before) return `${hour(h + 1)} menos ${m === 45 ? 'cuarto' : numberToSpanish(60 - m)}`;
  return `${hour(h)} y ${m === 15 ? 'cuarto' : numberToSpanish(m)}`;
}

// Eén geschreven getal kan op meer manieren zijn uitgesproken: 612 als 'seiscientos doce' of 'seis uno dos'.
const READINGS = [{}, { before: true }, { digits: true }];

function wordTokens(word, { before, digits } = {}) {
  const numeric = /\d/.test(word);
  const text = word.toLowerCase()
    .replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => ` ${timeToSpanish(+h, +m, before)} `)
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d),(\d)/g, '$1 con $2')
    .replace(/€/g, ' euros ').replace(/%/g, ' por ciento ')
    .replace(/\d+/g, (d) => ` ${digits ? [...d].map((x) => SMALL[x]).join(' ') : numberToSpanish(+d)} `);
  return normalise(text).split(' ').filter(Boolean).map((t) => ({ text: SHORT[t] ?? t, numeric }));
}

const words = (text) => text.replace(/€\s*(\d[\d.,]*)/g, '$1 €').split(/\s+/).filter(Boolean);

const numberForm = (t) => stripAccents(t).replace(/^un$|^una$/, 'uno').replace(/^veintiun(a?)$/, 'veintiuno').replace(/cientas$/, 'cientos');

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function same(target, given) {
  const a = stripAccents(target.text);
  const b = stripAccents(given.text);
  if (a === b) return true;
  if (target.numeric || given.numeric) return numberForm(a) === numberForm(b);
  // Namen schrijft een telefoon vaak anders: Tomás of Thomas, Róterdam of Rotterdam.
  return !!target.name && distance(a, b) <= (a.length >= 6 ? 2 : a.length >= 4 ? 1 : 0);
}

/** Legt twee rijen woorden zo gunstig mogelijk naast elkaar. Geeft paren [doel, gehoord]; null = geen tegenhanger. */
function align(target, given) {
  const cost = Array.from({ length: target.length + 1 }, (_, i) => Array.from({ length: given.length + 1 }, (_x, j) => i + j));
  for (let i = 1; i <= target.length; i++)
    for (let j = 1; j <= given.length; j++)
      cost[i][j] = Math.min(cost[i - 1][j - 1] + (same(target[i - 1], given[j - 1]) ? 0 : 1), cost[i - 1][j] + 1, cost[i][j - 1] + 1);
  const pairs = [];
  let i = target.length;
  let j = given.length;
  while (i || j) {
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + (same(target[i - 1], given[j - 1]) ? 0 : 1)) pairs.push([target[--i], given[--j]]);
    else if (i && cost[i][j] === cost[i - 1][j] + 1) pairs.push([target[--i], null]);
    else pairs.push([null, given[--j]]);
  }
  return pairs.reverse();
}

function compareOne(text, given) {
  const shown = words(text);
  const target = shown.flatMap((word, at) => {
    // Een hoofdletter midden in een zin is een naam.
    const name = at > 0 && !/[.?!]$/.test(shown[at - 1]) && /^[^\p{L}]*\p{Lu}/u.test(word);
    return wordTokens(word).map((t) => ({ ...t, at, name }));
  });
  const pairs = align(target, given);
  const hits = pairs.filter(([a, b]) => a && b && same(a, b));
  const share = pairs.length ? hits.length / pairs.length : 0;
  return {
    text,
    score: share === 1 ? 100 : Math.min(99, Math.round(share * 100)),
    accents: hits.some(([a, b]) => a.text !== b.text && !a.numeric && !b.numeric && !a.name),
    words: shown.map((word, at) => {
      const own = pairs.filter(([a]) => a?.at === at);
      const heard = own.map(([, b]) => b?.text).filter(Boolean).join(' ');
      const status = own.every(([a, b]) => b && same(a, b)) ? 'ok' : heard ? 'different' : 'missing';
      return { word, status, heard };
    }),
    extra: pairs.filter(([a]) => !a).map(([, b]) => b.text),
  };
}

/**
 * accepted: het voorbeeld en de andere goede antwoorden. Geeft het best passende terug:
 * { verdict: 'exact' | 'accent' | 'different', score (0-100), text, words: [{ word, status, heard }], extra }
 * status: 'ok' | 'different' (je zei iets anders) | 'missing' (niet gehoord)
 */
export function compareSpanish(input, accepted) {
  const readings = (/\d/.test(input) ? READINGS : [{}]).map((r) => words(input).flatMap((w) => wordTokens(w, r)));
  const results = accepted.flatMap((text) => readings.map((given) => compareOne(text, given)));
  const { accents, ...best } = results.reduce((a, b) => (b.score > a.score || (b.score === a.score && a.accents && !b.accents) ? b : a));
  return { verdict: best.score < 100 ? 'different' : accents ? 'accent' : 'exact', ...best };
}
