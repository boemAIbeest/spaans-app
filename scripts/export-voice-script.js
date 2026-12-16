import fs from 'node:fs';
import path from 'node:path';
import { readModules, readVoices, recordings, ROOT, speakable, TYPES } from './lib/modules.js';

// Gebruik: npm run export-voice-script -- --voices=<modus> [--ook-woorden]
//   primary  (standaard) elk item één keer, door de stem die in de JSON staat
//   two      zinnen door twee stemmen: de standaardstem en de variant uit audioVariants
//   all      zinnen door elke stem die bij de tekst past
//   rotate   zinnen zonder opname om de beurt verdeeld over alle stemmen in voices.json
// Met --ook-woorden geldt de modus ook voor woorden en flipcards. Dialoogregels houden altijd hun eigen stem.
const MODES = ['primary', 'two', 'all', 'rotate'];
const COLUMNS = ['id', 'targetFilePath', 'spanishText', 'type', 'moduleId', 'voiceId', 'speakerName', 'generatorVoice'];
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;

try {
  const mode = process.argv.find((a) => a.startsWith('--voices='))?.split('=')[1] ?? 'primary';
  if (!MODES.includes(mode)) throw new Error(`Onbekende modus "${mode}". Kies uit: ${MODES.join(', ')}.`);
  const alsoWords = process.argv.includes('--ook-woorden');
  const voices = readVoices();
  let turn = 0;

  const select = (item, type) => {
    const all = recordings(item, voices);
    if (mode === 'primary' || type === 'dialogue' || (type !== 'sentence' && !alsoWords)) return all.slice(0, 1);
    if (mode === 'two') return all.filter((r) => r.primary || item.audioVariants?.[r.voice.voiceId]);
    if (mode === 'all') return all;
    // rotate: volgende stem aan de beurt die bij deze tekst past
    const wanted = voices.map((_, i) => voices[(turn + i) % voices.length].voiceId);
    turn++;
    const pick = wanted.map((id) => all.find((r) => r.voice?.voiceId === id)).find(Boolean) ?? all[0];
    return all.some((r) => r.exists) ? [] : [pick];
  };

  const queue = readModules().flatMap(({ data }) =>
    TYPES.flatMap((t) =>
      speakable(data, t).flatMap((item) =>
        select(item, t.type).filter((r) => !r.exists).map((r) => ({
          id: item.id,
          targetFilePath: `public${r.path}`,
          spanishText: item[t.text],
          type: t.type,
          moduleId: data.moduleId,
          voiceId: r.voice?.voiceId ?? '',
          speakerName: r.voice?.name ?? '',
          generatorVoice: r.voice?.generatorVoice ?? '',
        })),
      ),
    ),
  );
  const csv = [COLUMNS.join(','), ...queue.map((row) => COLUMNS.map((c) => csvCell(row[c])).join(','))].join('\r\n');
  fs.writeFileSync(path.join(ROOT, 'voiceover-queue.json'), `${JSON.stringify(queue, null, 2)}\n`);
  fs.writeFileSync(path.join(ROOT, 'voiceover-queue.csv'), `${csv}\r\n`);

  const count = (key, value) => queue.filter((q) => q[key] === value).length;
  console.log(`Modus "${mode}": ${queue.length} opnames te maken.`);
  console.log(`  ${count('type', 'word')} woorden, ${count('type', 'card')} flipcards, ${count('type', 'sentence')} zinnen, ${count('type', 'dialogue')} dialoogregels`);
  console.log(`  Per stem: ${voices.map((v) => `${v.name} ${count('voiceId', v.voiceId)}`).join(', ')}`);
  if (voices.some((v) => !v.generatorVoice)) console.log('  Tip: vul in public/data/voices.json bij generatorVoice de naam of id van de stem in je generator in.');
  console.log('Geschreven: voiceover-queue.json en voiceover-queue.csv');
  console.log('targetFilePath is relatief aan de projectmap:', ROOT);
} catch (e) {
  console.error(`Exporteren mislukt. ${e.message}`);
  process.exitCode = 1;
}
