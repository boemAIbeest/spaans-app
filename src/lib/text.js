// Tekst vergelijken en opdelen. Puur, getest in tests/text.test.js.

export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const splitArticle = (es) => {
  const m = es.match(/^(el|la|los|las)\s+(.+)$/i);
  return m ? [m[1], m[2]] : [null, es];
};

export const stripAccents = (s) => s.replace(/ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'ñ');

export const normalise = (s) =>
  s.toLowerCase().normalize('NFC').replace(/[¿?¡!.,:;«»'"…()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Blokjes om een zin mee te bouwen, zonder hoofdletter of leesteken dat de volgorde verraadt. */
export function sentenceTiles(sentence, random = Math.random) {
  const tiles = sentence.wordBreakdown.map((b, i) => {
    const clean = b.es.replace(/[¿?¡!.,:;«»]/g, '').trim();
    const isName = normalise(b.es) === normalise(b.nl);
    return i === 0 && clean && !isName ? clean[0].toLowerCase() + clean.slice(1) : clean;
  }).filter(Boolean);
  const mixed = shuffle(tiles, random);
  // Korte zinnen liggen na het schudden vaak toevallig al goed: schuif ze dan één plek op.
  return mixed.join('|') === tiles.join('|') ? [...tiles.slice(1), ...tiles.slice(0, 1)] : mixed;
}

// Typen: accenten, lidwoorden, voornaamwoorden en tikfouten apart herkennen.

/** Alle accenten weg, ook de tilde op de n: 'años' en 'anos' worden gelijk. Alleen voor getypte antwoorden. */
export const foldSpanish = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

const plainWords = (s) => s.normalize('NFC').replace(/[¿?¡!.,:;«»'"…()]/g, ' ').split(/\s+/).filter(Boolean);
const sameLetters = (a, b) => foldSpanish(normalise(a)) === foldSpanish(normalise(b));

/** Legt het juiste antwoord naast het gegeven antwoord, woord voor woord: paren [doel, gegeven], null = ontbreekt. */
function pairWords(target, given) {
  const cost = Array.from({ length: target.length + 1 }, (_, i) => Array.from({ length: given.length + 1 }, (_x, j) => i + j));
  const swap = (i, j) => cost[i - 1][j - 1] + (sameLetters(target[i - 1], given[j - 1]) ? 0 : 1);
  for (let i = 1; i <= target.length; i++)
    for (let j = 1; j <= given.length; j++) cost[i][j] = Math.min(swap(i, j), cost[i - 1][j] + 1, cost[i][j - 1] + 1);
  const pairs = [];
  let i = target.length;
  let j = given.length;
  while (i || j) {
    if (i && j && cost[i][j] === swap(i, j)) pairs.push([target[--i], given[--j]]);
    else if (i && cost[i][j] === cost[i - 1][j] + 1) pairs.push([target[--i], null]);
    else pairs.push([null, given[--j]]);
  }
  return pairs.reverse();
}

/** [{ text, status: 'ok' | 'accent' | 'wrong' | 'missing' | 'extra', expected? }] */
export function diffWords(target, given) {
  return pairWords(plainWords(target), plainWords(given)).map(([t, g]) => {
    if (!g) return { text: t, status: 'missing', expected: t };
    if (!t) return { text: g, status: 'extra' };
    if (normalise(t) === normalise(g)) return { text: t, status: 'ok' };
    return { text: g, status: sameLetters(t, g) ? 'accent' : 'wrong', expected: t };
  });
}

const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);
// Het Spaans laat het onderwerp meestal weg. Erbij zetten mag als het bij de Nederlandse zin past.
const PRONOUNS = {
  yo: /\bik\b/i, tú: /\b(je|jij)\b/i, usted: /\bu\b/i, él: /\bhij\b/i, ella: /\b(zij|ze)\b/i, nosotros: /\b(wij|we)\b/i, nosotras: /\b(wij|we)\b/i,
  vosotros: /\bjullie\b/i, vosotras: /\bjullie\b/i, ellos: /\b(zij|ze)\b/i, ellas: /\b(zij|ze)\b/i, ustedes: /\b(jullie|u)\b/i,
};
const isPronoun = (w) => Object.keys(PRONOUNS).some((p) => sameLetters(p, w));
const PREPOSITIONS = new Set(['a', 'con', 'de', 'en', 'entre', 'para', 'por', 'sin']);

function splitPronouns(text) {
  const all = normalise(text).split(' ');
  const droppable = (w, i) => w in PRONOUNS && i < all.length - 1 && !PREPOSITIONS.has(all[i - 1]);
  return { rest: all.filter((w, i) => !droppable(w, i)).join(' '), dropped: all.filter(droppable) };
}

/** Is het enige verschil een voornaamwoord dat weg mag of erbij mag? */
function pronounOnly(target, given, nl) {
  const t = splitPronouns(target);
  const g = splitPronouns(given);
  if (!sameLetters(t.rest, g.rest) || !t.dropped.length === !g.dropped.length) return null;
  if (g.dropped.some((p) => !PRONOUNS[p].test(nl))) return null;
  return t.rest === g.rest ? 'correct' : 'accent';
}

/** Eén letter te veel, te weinig, anders of omgewisseld. */
function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const tail = (x, n) => x.slice(i + n);
  return tail(a, 1) === tail(b, 1) || tail(a, 1) === tail(b, 0) || tail(a, 0) === tail(b, 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && tail(a, 2) === tail(b, 2));
}

/** Werkwoordsvormen uit de lessen: voor het gat in een zin, en om een verkeerde vorm van een typefout te onderscheiden. */
export const VERBS = new Set(`soy eres es somos son estoy estás está estamos están fue tengo tienes tiene tenemos tienen hablo hablas habla hablamos hablan hablar
  vivo vives vive vivimos viven llamo llamas llama trabajo trabajas trabaja estudio estudias estudia quiero quieres quiere queremos quieren quería puedo puedes
  puede podemos pueden hay veo ves ve vemos bebo bebes bebe cenamos cena ceno duermo duermes duerme empieza empiezan funciona funcionan escribo escribe dice digo
  pronuncia aprendo aprendes desayuno desayunas acuesto acostamos levanto levantas ducho sale salgo gire siga gusta gustan duele duelen juego juegas llueve voy vas va
  vamos van visitar comido viajamos estado robado busco buscas compro compras hace hacen hago encontrado traer trae pagar nadar cambiar pido pides como comemos comen`.split(/\s+/));
const VERB_FORMS = new Set([...VERBS].map(foldSpanish));

/** Zelfde lengte en alleen een andere laatste klinker (ook vóór een s of n): hablo/habla, hablas/hables, bueno/buena. */
function otherEnding(a, b) {
  const [, stemA, vowelA, endA] = a.match(/^(.*)([aeiou])([sn]?)$/) ?? [];
  const [, stemB, vowelB, endB] = b.match(/^(.*)([aeiou])([sn]?)$/) ?? [];
  return !!vowelA && stemA === stemB && endA === endB && vowelA !== vowelB;
}

/** Wat is er bijna goed? Geeft 'article', 'pronoun', 'typo' of null; 'ending' en 'verb' zijn grammaticafouten. */
function nearMiss(diff) {
  const bad = diff.filter((d) => !['ok', 'accent'].includes(d.status));
  if (bad.length !== 1) return null;
  const [{ text, expected, status }] = bad;
  const [a, b] = [expected ?? text, text].map((w) => w.toLowerCase());
  if (ARTICLES.has(a) && ARTICLES.has(b)) return 'article';
  if (status !== 'wrong') return isPronoun(a) ? 'pronoun' : null;
  const [x, y] = [a, b].map(foldSpanish);
  if (otherEnding(x, y)) return 'ending';
  if (x.length < 4 || !oneTypo(x, y)) return null;
  return VERB_FORMS.has(y) ? 'verb' : 'typo';
}

const GRAMMAR = { ending: 'Nog niet goed. Let op de uitgang.', verb: 'Nog niet goed. Let op de werkwoordsvorm.' };
const NEAR = {
  article: 'Bijna goed. Kijk nog eens naar het lidwoord.',
  pronoun: 'Bijna goed. Kijk nog eens naar het voornaamwoord.',
  typo: 'Bijna goed. Er zit nog een tikfout in.',
};

/**
 * Controleert een getypt antwoord tegen alle goede antwoorden. `nl` is de Nederlandse opdracht;
 * zonder `nl` is het een dictee en moet elk woord er staan.
 */
export function checkTyped(input, accepted, nl = null) {
  const given = normalise(input);
  const result = (verdict, expected, message, diff = diffWords(expected, input)) => ({ verdict, given: input.trim(), expected, diff, message });
  const accent = (expected, diff) => {
    const d = diff ?? diffWords(expected, input);
    const words = d.filter((x) => x.status === 'accent').map((x) => `${x.expected.toLowerCase()}, niet ${x.text.toLowerCase()}`);
    return result('accent', expected, `Goed! Let op het accent: ${words.join('; ')}.`, d);
  };
  if (!given) return result('wrong', accepted[0], 'Nog niet goed. Kijk goed naar het antwoord.');

  const exact = accepted.find((a) => normalise(a) === given);
  if (exact) return result('correct', exact, 'Helemaal goed!');
  const folded = accepted.find((a) => sameLetters(a, given));
  if (folded) return accent(folded);
  if (nl) {
    for (const a of accepted) {
      const verdict = pronounOnly(a, given, nl);
      if (!verdict) continue;
      const diff = diffWords(a, input).filter((d) => d.status !== 'missing').map((d) => (d.status === 'extra' ? { text: d.text, status: 'ok' } : d));
      return verdict === 'accent' ? accent(a, diff) : result('correct', a, 'Helemaal goed!', diff);
    }
  }
  const options = accepted.map((a) => ({ a, diff: diffWords(a, input) }));
  const misses = (o) => o.diff.filter((d) => !['ok', 'accent'].includes(d.status)).length;
  const best = options.reduce((x, y) => (misses(y) < misses(x) ? y : x));
  const near = nearMiss(best.diff);
  return NEAR[near] ? result('almost', best.a, NEAR[near], best.diff) : result('wrong', best.a, GRAMMAR[near] ?? 'Nog niet goed. Kijk goed naar het antwoord.', best.diff);
}
