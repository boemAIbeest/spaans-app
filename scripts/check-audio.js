import path from 'node:path';
import { readModules, readVoices, recordings, speakable, TYPES, validate } from './lib/modules.js';

// Gebruik: npm run check-audio              overzicht met ontbrekende standaardopnames
//          npm run check-audio -- --kort    alleen de tellingen
//          npm run check-audio -- --stemmen ook ontbrekende stemvarianten van zinnen
const short = process.argv.includes('--kort');
const showVariants = process.argv.includes('--stemmen');

try {
  const voices = readVoices();
  const modules = readModules();
  const seen = new Set();
  const problems = [];
  const total = { present: 0, all: 0, variants: 0, variantsAll: 0 };
  const perVoice = Object.fromEntries(voices.map((v) => [v.voiceId, { primary: 0, primaryAll: 0, variants: 0 }]));

  for (const module of modules) {
    const { entry, data } = module;
    const errors = validate(module, seen, voices);
    problems.push(...errors.map((e) => `${entry.file}: ${e}`));
    if (errors.length) { console.log(`Module ${String(entry.order).padStart(2, '0')} ${entry.title}: overgeslagen, zie de fouten onderaan`); continue; }
    const missing = [];
    const counts = TYPES.map((t) => {
      const items = speakable(data, t);
      const absent = [];
      const absentVariants = [];
      for (const item of items) {
        for (const r of recordings(item, voices)) {
          const tally = r.voice && perVoice[r.voice.voiceId];
          if (r.primary) {
            if (tally) { tally.primaryAll++; tally.primary += r.exists; }
            if (!r.exists) absent.push(path.basename(r.path));
          } else if (t.key === 'sentences') {
            total.variantsAll++;
            total.variants += r.exists;
            if (r.exists) tally.variants++; else absentVariants.push(path.basename(r.path));
          } else if (r.exists) tally.variants++;
        }
      }
      if (absent.length) missing.push(`   ${t.folder}/: ${absent.join(', ')}`);
      if (showVariants && absentVariants.length) missing.push(`   ${t.folder}/ (varianten): ${absentVariants.join(', ')}`);
      total.present += items.length - absent.length;
      total.all += items.length;
      return `${items.length - absent.length}/${items.length} ${t.label}`;
    });
    console.log(`Module ${String(entry.order).padStart(2, '0')} ${entry.title}: ${counts.join(', ')} aanwezig`);
    if (missing.length && !short) console.log(`  Ontbreekt:\n${missing.join('\n')}\n`);
  }

  console.log('\nPer stem (standaardopnames):');
  for (const v of voices) {
    const c = perVoice[v.voiceId];
    console.log(`  ${v.name} (${v.voiceId}): ${c.primary}/${c.primaryAll}${c.variants ? `, plus ${c.variants} extra varianten` : ''}`);
  }
  console.log(`\nTotaal: ${total.present} van ${total.all} standaardopnames aanwezig, ${total.all - total.present} ontbreken nog.`);
  console.log(`Extra stemvarianten bij zinnen: ${total.variants} van ${total.variantsAll} mogelijk (niet verplicht).`);
  if (total.present < total.all) console.log('Maak de wachtrij voor je voice-over generator met: npm run export-voice-script');
  if (problems.length) {
    console.error(`\n${problems.length} fout(en) in de JSON:\n- ${problems.join('\n- ')}`);
    process.exitCode = 1;
  } else console.log(`JSON-controle: ${modules.length} modules en ${voices.length} stemmen, 0 fouten.`);
} catch (e) {
  console.error(`Fout bij het lezen van de data. ${e.message}`);
  process.exitCode = 1;
}
