import test from 'node:test';
import assert from 'node:assert/strict';
import { audioCandidates, browserVoice, eligibleVoices } from '../src/lib/voices.js';
import { readModules, readVoices } from '../scripts/lib/modules.js';

const modules = readModules().map((m) => m.data);
const voices = readVoices();

test('stemmen: varianten, vaste stem en passend geslacht', () => {
  const s = modules[0].sentences.find((x) => x.es.startsWith('Encantada'));
  assert.equal(s.speakerGender, 'v');
  assert.ok(eligibleVoices(s, voices).every((v) => v.gender === 'v'));
  const c = audioCandidates(s, voices);
  assert.equal(c[0].path, s.audio);
  assert.ok(c.some((x) => x.path.endsWith('__es-f-valeria.mp3')));
  const line = { ...modules[0].dialogues[0].lines[0], fixedVoice: true };
  assert.deepEqual(audioCandidates(line, voices), [{ voiceId: line.voiceId, path: line.audio }]);
  const one = [{ lang: 'es-ES', name: 'Google español' }, { lang: 'nl-NL', name: 'Frank' }];
  const pitches = voices.map((v) => browserVoice(v, voices, one).pitch);
  assert.equal(new Set(pitches).size, 4);
  const two = [{ lang: 'es-ES', name: 'Microsoft Elvira' }, { lang: 'es-ES', name: 'Microsoft Alvaro' }];
  assert.equal(browserVoice(voices[1], voices, two).voice.name, 'Microsoft Alvaro');
  assert.equal(browserVoice(voices[0], voices, [{ lang: 'nl-NL', name: 'x' }]).voice, null);
});
