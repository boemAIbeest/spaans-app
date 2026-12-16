// Tekst vergelijken en opdelen. Puur, getest in tests/learning.test.js.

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

/** Controleert een getypt woord. Geeft 'exact', 'accent', 'article' of 'wrong' terug. */
export function checkAnswer(input, accepted) {
  const given = normalise(input);
  if (!given) return 'wrong';
  const options = accepted.map(normalise);
  if (options.includes(given)) return 'exact';
  if (options.some((o) => stripAccents(o) === stripAccents(given))) return 'accent';
  if (options.some((o) => stripAccents(splitArticle(o)[1]) === stripAccents(splitArticle(given)[1]))) return 'article';
  return 'wrong';
}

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
