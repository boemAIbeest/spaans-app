import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audioCandidates, eligibleVoices, otherExtension } from '../../src/lib/voices.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PUBLIC = path.join(ROOT, 'public');
export const TYPES = [
  { key: 'words', type: 'word', label: 'woorden', folder: 'words', code: 'w', text: 'es' },
  { key: 'flashcards', type: 'card', label: 'flipcards', folder: 'cards', code: 'c', text: 'frontEs' },
  { key: 'sentences', type: 'sentence', label: 'zinnen', folder: 'sentences', code: 's', text: 'es' },
  { key: 'dialogues', type: 'dialogue', label: 'dialoogregels', folder: 'dialogues', text: 'es' },
];

const POS = ['zelfstandig naamwoord', 'werkwoord', 'bijvoeglijk naamwoord', 'bijwoord', 'uitdrukking', 'voorzetsel'];
const GENDER = ['m', 'v', 'onzijdig', null];
const CATEGORY = ['woordenschat', 'zinnetje', 'werkwoordsvorm'];
const REQUIRED = {
  words: ['id', 'es', 'nl', 'pos', 'exampleEs', 'exampleNl', 'note', 'audio'],
  flashcards: ['id', 'category', 'frontEs', 'backNl', 'hint', 'explanation', 'audio'],
  sentences: ['id', 'es', 'nl', 'literalNl', 'grammarTip', 'audio'],
};

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    throw new Error(`${path.relative(ROOT, file)}: ${e.message}`);
  }
}

export function readModules(level = 'beginner') {
  const index = readJson(path.join(PUBLIC, 'data', level, 'index.json'));
  return index.sort((a, b) => a.order - b.order).map((entry) => ({ entry, data: readJson(path.join(PUBLIC, entry.file)) }));
}

export function readVoices() {
  const voices = readJson(path.join(PUBLIC, 'data', 'voices.json'));
  const ids = voices.map((v) => v.voiceId);
  for (const v of voices) {
    if (!/^[a-z0-9-]+$/i.test(v.voiceId ?? '')) throw new Error(`voices.json: voiceId "${v.voiceId}" mag alleen letters, cijfers en streepjes bevatten.`);
    if (!v.name || !['m', 'v'].includes(v.gender)) throw new Error(`voices.json: "${v.voiceId}" mist een naam of een geldig geslacht (m of v).`);
  }
  if (new Set(ids).size !== ids.length) throw new Error('voices.json: een voiceId komt dubbel voor.');
  return voices;
}

/** Alle inspreekbare items van één soort. Bij dialogen zijn dat de losse regels, met een vaste stem. */
export const speakable = (data, t) =>
  t.key === 'dialogues'
    ? (data.dialogues ?? []).flatMap((d) => d.lines.map((l) => ({ ...l, id: l.lineId, fixedVoice: true })))
    : (data[t.key] ?? []);

/** Controleert een module tegen het afgesproken schema en geeft een lijst met fouten terug. */
export function validate({ entry, data }, seen = new Set(), voices = []) {
  const errors = [];
  if (data.moduleId !== entry.moduleId) errors.push(`moduleId is "${data.moduleId}", maar index.json zegt "${entry.moduleId}"`);
  for (const k of ['level', 'title', 'description', 'grammarSummary']) if (!data[k]) errors.push(`"${k}" ontbreekt`);
  const wordIds = new Set((data.words ?? []).map((w) => w.id));
  const voice = (id) => voices.find((v) => v.voiceId === id);
  const checkVoices = (x, at) => {
    if (x.voiceId !== undefined && !voice(x.voiceId)) errors.push(`${at}: stem "${x.voiceId}" staat niet in voices.json`);
    if (x.speakerGender !== undefined && !['m', 'v'].includes(x.speakerGender)) errors.push(`${at}: speakerGender moet "m" of "v" zijn`);
    else if (x.speakerGender && voice(x.voiceId) && voice(x.voiceId).gender !== x.speakerGender) errors.push(`${at}: stem ${x.voiceId} past niet bij de tekst (${x.speakerGender})`);
    for (const id of Object.keys(x.audioVariants ?? {})) if (!voice(id)) errors.push(`${at}: audioVariants noemt onbekende stem "${id}"`);
  };
  for (const t of TYPES.filter((x) => x.key !== 'dialogues')) {
    if (!Array.isArray(data[t.key])) { errors.push(`lijst "${t.key}" ontbreekt`); continue; }
    for (const x of data[t.key]) {
      const at = x.id ?? JSON.stringify(x).slice(0, 60);
      for (const f of REQUIRED[t.key]) if (typeof x[f] !== 'string' || !x[f].trim()) errors.push(`${at}: veld "${f}" ontbreekt of is leeg`);
      if (!new RegExp(`^${data.moduleId}-${t.code}-\\d{3,}$`).test(x.id)) errors.push(`${at}: id past niet bij deze module`);
      if (seen.has(x.id)) errors.push(`${at}: id komt dubbel voor`);
      seen.add(x.id);
      if (!new RegExp(`^/audio/${data.level}/${t.folder}/${x.id}\\.(mp3|wav)$`).test(x.audio ?? '')) errors.push(`${at}: audiopad klopt niet (${x.audio})`);
      checkVoices(x, at);
      if (t.key === 'words') {
        if (!POS.includes(x.pos)) errors.push(`${at}: onbekende woordsoort "${x.pos}"`);
        if (!GENDER.includes(x.gender)) errors.push(`${at}: onbekend geslacht "${x.gender}"`);
      }
      if (t.key === 'flashcards') {
        if (!CATEGORY.includes(x.category)) errors.push(`${at}: onbekende categorie "${x.category}"`);
        if (x.linkedWordId && !wordIds.has(x.linkedWordId)) errors.push(`${at}: gekoppeld woord ${x.linkedWordId} bestaat niet`);
      }
      if (t.key === 'sentences') {
        if (![1, 2, 3].includes(x.difficulty)) errors.push(`${at}: difficulty moet 1, 2 of 3 zijn`);
        if (!Array.isArray(x.wordBreakdown) || !x.wordBreakdown.length || x.wordBreakdown.some((b) => !b.es || !b.nl)) errors.push(`${at}: wordBreakdown is onvolledig`);
        if (x.acceptedAlternatives !== undefined && (!Array.isArray(x.acceptedAlternatives) || x.acceptedAlternatives.some((a) => typeof a !== 'string' || !a.trim()))) errors.push(`${at}: acceptedAlternatives moet een lijst met zinnen zijn`);
        if (!Array.isArray(x.linkedWordIds)) errors.push(`${at}: linkedWordIds moet een lijst zijn`);
        else for (const id of x.linkedWordIds) if (!wordIds.has(id)) errors.push(`${at}: gekoppeld woord ${id} bestaat niet`);
      }
    }
  }
  for (const d of data.dialogues ?? []) {
    if (!new RegExp(`^${data.moduleId}-d-\\d{3,}$`).test(d.id)) errors.push(`${d.id}: id past niet bij deze module`);
    for (const f of ['title', 'situationNl']) if (!d[f]) errors.push(`${d.id}: veld "${f}" ontbreekt`);
    for (const l of d.lines ?? []) {
      const at = l.lineId;
      if (!at?.startsWith(`${d.id}-l-`) || seen.has(at)) errors.push(`${d.id}: regel-id "${at}" klopt niet of komt dubbel voor`);
      seen.add(at);
      for (const f of ['es', 'nl', 'literalNl', 'grammarNote', 'voiceId']) if (!l[f]) errors.push(`${at}: veld "${f}" ontbreekt`);
      if (!d.speakers?.[l.speaker]) errors.push(`${at}: spreker "${l.speaker}" bestaat niet`);
      else if (d.speakers[l.speaker].voiceId !== l.voiceId) errors.push(`${at}: voiceId wijkt af van spreker ${l.speaker}`);
      if (!new RegExp(`^/audio/${data.level}/dialogues/${at}\\.(mp3|wav)$`).test(l.audio ?? '')) errors.push(`${at}: audiopad klopt niet (${l.audio})`);
      checkVoices(l, at);
    }
    if (!d.lines?.length) errors.push(`${d.id}: heeft geen regels`);
    for (const q of d.comprehensionQuestions ?? []) if (!q.questionNl || !(q.options?.length >= 2) || !q.options[q.answerIndex]) errors.push(`${d.id}: begripsvraag "${q.id}" is onvolledig`);
  }
  return errors;
}

/** Een bestand telt mee als het bestaat en niet leeg is. Een wav in plaats van een mp3 (of andersom) is ook goed. */
export const fileExists = (audioPath) =>
  [audioPath, otherExtension(audioPath)].some((p) => {
    const full = path.join(PUBLIC, p);
    return fs.existsSync(full) && fs.statSync(full).size > 0;
  });

/** Per passende stem: waar hoort de opname, en is die er al? De eerste is de standaardstem. */
export function recordings(item, voices) {
  const candidates = audioCandidates(item, voices);
  const list = eligibleVoices(item, voices).map((voice) => {
    const own = candidates.filter((c) => c.voiceId === voice.voiceId);
    return { voice, path: own[0].path, exists: own.some((c) => fileExists(c.path)), primary: voice.voiceId === item.voiceId };
  });
  // Item zonder voiceId: de standaardopname is van een onbekende stem.
  if (!list.some((r) => r.primary)) list.unshift({ voice: null, path: item.audio, exists: fileExists(item.audio), primary: true });
  return list.sort((a, b) => b.primary - a.primary);
}
