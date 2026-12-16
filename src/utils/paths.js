// Op GitHub Pages staat de app in een submap. Een pad dat met "/" begint wijst daar naar de verkeerde plek,
// dus alles uit public/ (data en audio) loopt via resolveAssetPath.

const BASE = import.meta.env?.BASE_URL ?? './';

/** '/audio/x.mp3', 'audio/x.mp3' en './audio/x.mp3' zonder begin: zo staat het ook in audio-index.json. */
export const assetKey = (path) => path.replace(/^(?:\.?\/)+/, '');

/** Volledige adressen (https:, blob:, data:) blijven zoals ze zijn. */
export const resolveAssetPath = (path) => (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path) ? path : BASE + assetKey(path));
