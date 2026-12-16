// Afspraken over stemmen en bestandsnamen. Gedeeld door de app en de scripts in scripts/.
//
// Een item heeft één standaardopname (`audio`, ingesproken door `voiceId`) en eventueel varianten.
// Varianten staan in `audioVariants`, of heten gewoon <bestand>__<voiceId>.mp3: die vindt de app vanzelf.

export const variantPath = (audio, voiceId) => audio.replace(/(\.\w+)$/, `__${voiceId}$1`);

export const otherExtension = (path) => (/\.mp3$/i.test(path) ? path.replace(/\.mp3$/i, '.wav') : path.replace(/\.wav$/i, '.mp3'));

/** Stemmen die bij de tekst passen. 'Encantada, soy Lucía' hoort bijvoorbeeld bij een vrouwenstem. */
export const eligibleVoices = (item, voices) => {
  if (item.fixedVoice) return voices.filter((v) => v.voiceId === item.voiceId);
  return voices.filter((v) => !item.speakerGender || v.gender === item.speakerGender);
};

/** Alle plekken waar een opname van dit item kan staan, met de stem die erbij hoort. */
export function audioCandidates(item, voices) {
  if (!item.audio) return [];
  const list = [{ voiceId: item.voiceId ?? null, path: item.audio }];
  if (item.fixedVoice) return list;
  for (const { voiceId } of eligibleVoices(item, voices)) list.push({ voiceId, path: item.audioVariants?.[voiceId] ?? variantPath(item.audio, voiceId) });
  return list;
}

const FEMALE = /elvira|helena|laura|m[oó]nica|paulina|dalia|sabina|marisol|abril|ximena|luc[ií]a|paloma|female|mujer/i;
const MALE = /[aá]lvaro|pablo|jorge|diego|ra[uú]l|juan|arnau|dario|\bmale|hombre/i;

/**
 * Kiest per stemprofiel een zo passend mogelijke Spaanse browserstem. Heeft de browser er maar één,
 * dan maakt een andere toonhoogte de sprekers toch uit elkaar te houden.
 */
export function browserVoice(profile, voices, browserVoices) {
  const lang = (v) => v.lang.replace('_', '-').toLowerCase();
  const spanish = browserVoices.filter((v) => /^es(-|$)/.test(lang(v)));
  if (!spanish.length) return { voice: null, pitch: 1 };
  const latin = /latijns|mexic|argentin|colombia|latin/i.test(profile?.region ?? '');
  const fits = { v: FEMALE, m: MALE }[profile?.gender];
  const clashes = { v: MALE, m: FEMALE }[profile?.gender];
  const score = (v) => ((lang(v) !== 'es-es') === latin ? 2 : 0) + (fits?.test(v.name) ? 4 : 0) - (clashes?.test(v.name) ? 4 : 0);
  const ranked = [...spanish].sort((a, b) => score(b) - score(a));
  const best = ranked.filter((v) => score(v) === score(ranked[0]));
  // Twee profielen met hetzelfde geslacht krijgen zo mogelijk elk een eigen stem.
  const peers = voices.filter((v) => v.gender === profile?.gender);
  const rank = Math.max(0, peers.findIndex((v) => v.voiceId === profile?.voiceId));
  const voice = best[rank % best.length];
  const base = fits?.test(voice.name) ? 1 : { v: 1.12, m: 0.82 }[profile?.gender] ?? 1;
  return { voice, pitch: best.length > rank ? base : base + rank * 0.1 };
}

export const voiceLabel = (v) => `${v.name}, ${v.region}`;
